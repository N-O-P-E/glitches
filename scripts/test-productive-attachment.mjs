#!/usr/bin/env node
/**
 * Test script: Productive.io attachment flow
 * Usage: node scripts/test-productive-attachment.mjs
 */

const API_TOKEN = '7e86d4d3-0b76-45c2-addc-5dab34247d46';
const ORG_ID = '21562';
// 1x1 red pixel JPEG (tiny test image)
const TEST_IMAGE_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABgUEB/8QAIRAAAQMEAgMAAAAAAAAAAAAAAQIDBAUREiExQVH/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AqelrnVdJqrW3ZNQ5JkTGUbfZR2UpB4AA6ADoAAAAAB//2Q==';

const headers = {
  'X-Auth-Token': API_TOKEN,
  'X-Organization-Id': ORG_ID,
  Accept: 'application/vnd.api+json',
  'Content-Type': 'application/vnd.api+json',
};

const BASE = 'https://api.productive.io/api/v2';

async function req(method, path, body) {
  const h = { 'X-Auth-Token': API_TOKEN, 'X-Organization-Id': ORG_ID, Accept: 'application/vnd.api+json' };
  if (body) h['Content-Type'] = 'application/vnd.api+json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { ok: res.ok, status: res.status, json };
}

async function run() {
  console.log('=== Productive Attachment Test ===\n');

  // 0. Validate credentials
  console.log('Step 0: Validating credentials...');
  const me = await req('GET', '/projects?page[size]=1');
  if (!me.ok) {
    console.error('❌ Auth failed:', me.status, JSON.stringify(me.json).slice(0, 200));
    process.exit(1);
  }
  console.log('✅ Auth OK\n');

  // 1. Fetch projects
  console.log('Step 1: Fetching projects...');
  const projects = await req('GET', '/projects?filter[status]=1&page[size]=5&sort=name');
  if (!projects.ok || !projects.json?.data?.length) {
    console.error('❌ No projects:', projects.status, JSON.stringify(projects.json).slice(0, 200));
    process.exit(1);
  }
  const project = projects.json.data[0];
  const projectId = project.id;
  console.log(`✅ Using project: ${projectId} (${project.attributes?.name})\n`);

  const lists = await req('GET', `/task_lists?filter[project_id]=${projectId}&filter[status]=1&page[size]=5`);
  const taskListId = lists.json?.data?.[0]?.id;
  if (!taskListId) {
    console.error('❌ No task lists for project', projectId);
    process.exit(1);
  }
  console.log(`   Task list: ${taskListId} (${lists.json.data[0]?.attributes?.name})\n`);

  // 2. Create test task
  console.log('Step 2: Creating test task...');
  const task = await req('POST', '/tasks', {
    data: {
      type: 'tasks',
      attributes: { title: '[VIR Test] Attachment test - safe to delete' },
      relationships: {
        project: { data: { type: 'projects', id: projectId } },
        task_list: { data: { type: 'task_lists', id: taskListId } },
      },
    },
  });
  if (!task.ok) {
    console.error('❌ Task creation failed:', task.status, JSON.stringify(task.json).slice(0, 300));
    process.exit(1);
  }
  const taskId = task.json?.data?.id;
  console.log(`✅ Task created: ${taskId}\n`);

  // 3. Test attachment — try different attachable_types
  for (const attachableType of ['Comment', 'comment', 'Task', 'task']) {
    console.log(`Step 3a: Create attachment record (attachable_type: '${attachableType}')...`);
    const blob = Buffer.from(TEST_IMAGE_BASE64, 'base64');
    const attCreate = await req('POST', '/attachments', {
      data: {
        type: 'attachments',
        attributes: {
          name: 'test-screenshot.jpg',
          content_type: 'image/jpeg',
          size: blob.length,
          attachable_type: attachableType,
        },
      },
    });
    if (!attCreate.ok) {
      console.log(`  ❌ ${attachableType}: ${attCreate.status} — ${JSON.stringify(attCreate.json?.errors?.[0] ?? attCreate.json).slice(0, 150)}`);
      continue;
    }
    const attachmentId = attCreate.json?.data?.id;
    const awsPolicy = attCreate.json?.data?.attributes?.aws_policy;
    console.log(`  ✅ attachment id: ${attachmentId}, aws_policy present: ${!!awsPolicy}`);
    if (awsPolicy) {
      console.log(`  FULL aws_policy: ${JSON.stringify(awsPolicy, null, 2)}`);
    }
    console.log(`  FULL attributes: ${JSON.stringify(attCreate.json?.data?.attributes, null, 2)}`);

    if (!awsPolicy) continue;

    // S3 upload — aws_policy IS the fields (no nested .fields), URL is the hardcoded bucket
    const S3_URL = 'https://productive-files-production.s3.eu-west-1.amazonaws.com';
    console.log('Step 3b: S3 upload...');
    const formData = new FormData();
    Object.entries(awsPolicy).forEach(([k, v]) => { if (k !== 'file') formData.append(k, String(v)); });
    formData.append('file', new Blob([blob], { type: 'image/jpeg' }), 'test-screenshot.jpg');
    const s3Res = await fetch(S3_URL, { method: 'POST', body: formData });
    const s3Text = await s3Res.text();
    console.log(`  S3 status: ${s3Res.status}`);
    console.log(`  S3 Location header: ${s3Res.headers.get('Location')}`);
    if (!s3Res.ok && s3Res.status !== 201 && s3Res.status !== 204) {
      console.log(`  ❌ S3 failed: ${s3Text.slice(0, 300)}`);
      continue;
    }
    const s3Location = s3Res.headers.get('Location') ??
      `${S3_URL}/${awsPolicy.key ?? ''}`.replace(/([^:])\/\/+/, '$1/');
    console.log(`  ✅ s3Location: ${s3Location}`);

    // PATCH attachment
    console.log('Step 3c: PATCH attachment with temp_url...');
    const patch = await req('PATCH', `/attachments/${attachmentId}`, {
      data: { type: 'attachments', id: attachmentId, attributes: { temp_url: s3Location } },
    });
    console.log(`  PATCH status: ${patch.status} ${patch.ok ? '✅' : '❌'}`);
    if (!patch.ok) console.log(`  Error: ${JSON.stringify(patch.json?.errors?.[0] ?? patch.json).slice(0, 200)}`);

    // Approach A: PATCH task directly with attachment relationship
    console.log('Step 3d-A: PATCH task directly with attachment...');
    const taskPatch = await req('PATCH', `/tasks/${taskId}`, {
      data: {
        type: 'tasks',
        id: taskId,
        relationships: { attachments: { data: [{ type: 'attachments', id: attachmentId }] } },
      },
    });
    console.log(`  PATCH task: ${taskPatch.status} ${taskPatch.ok ? '✅' : '❌'}`);
    if (!taskPatch.ok) console.log(`    ${JSON.stringify(taskPatch.json?.errors?.[0]).slice(0, 200)}`);

    // Approach B: Comment with commentable_type + commentable_id in attributes
    console.log('Step 3d-B: Comment with commentable attrs...');
    for (const ct of ['Task', 'tasks', 'task', 'Tasks']) {
      const c = await req('POST', '/comments', {
        data: {
          type: 'comments',
          attributes: { body: '', commentable_type: ct, commentable_id: parseInt(taskId) },
          relationships: { attachments: { data: [{ type: 'attachments', id: attachmentId }] } },
        },
      });
      console.log(`  commentable_type '${ct}': ${c.status} ${c.ok ? '✅' : '❌'}`);
      if (!c.ok) console.log(`    ${JSON.stringify(c.json?.errors?.[0]).slice(0, 150)}`);
      if (c.ok) break;
    }

    // Approach C: Comment with relationships.commentable
    console.log('Step 3d-C: Comment with relationships.commentable...');
    for (const ct of ['Task', 'tasks']) {
      const c = await req('POST', '/comments', {
        data: {
          type: 'comments',
          attributes: { body: '' },
          relationships: {
            commentable: { data: { type: ct, id: taskId } },
            attachments: { data: [{ type: 'attachments', id: attachmentId }] },
          },
        },
      });
      console.log(`  commentable rel type '${ct}': ${c.status} ${c.ok ? '✅' : '❌'}`);
      if (!c.ok) console.log(`    ${JSON.stringify(c.json?.errors?.[0]).slice(0, 150)}`);
      if (c.ok) break;
    }
    console.log('');
    break;
  }

  console.log(`\n🔗 Check task: https://app.productive.io/${ORG_ID}/tasks/${task.json?.data?.id}`);
}

run().catch(err => { console.error('Fatal:', err); process.exit(1); });
