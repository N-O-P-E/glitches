#!/usr/bin/env node
/**
 * Test script: Productive.io attachment flow
 * Usage: node scripts/test-productive-attachment.mjs
 */

const API_TOKEN = process.env.PRODUCTIVE_TOKEN ?? ''; // export PRODUCTIVE_TOKEN=your-token
const ORG_ID = process.env.PRODUCTIVE_ORG_ID ?? '';   // export PRODUCTIVE_ORG_ID=your-org-id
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

  // 3. Test clean 3-step flow: create with task_id → S3 upload → PATCH temp_url
  console.log('\n=== CLEAN 3-STEP TEST (task_id at create) ===');
  {
    const blob2 = Buffer.from(TEST_IMAGE_BASE64, 'base64');
    const c = await req('POST', '/attachments', {
      data: { type: 'attachments', attributes: { name: 'screenshot-clean.jpg', content_type: 'image/jpeg', size: blob2.length, task_id: parseInt(taskId, 10) } },
    });
    console.log(`Create (task_id): ${c.status} id=${c.json?.data?.id}`);
    if (c.ok) {
      const aid = c.json?.data?.id;
      const aws = c.json?.data?.attributes?.aws_policy;
      if (aws) {
        const fd = new FormData();
        Object.entries(aws).forEach(([k, v]) => { if (k !== 'file') fd.append(k, String(v)); });
        fd.append('file', new Blob([blob2], { type: 'image/jpeg' }), 'screenshot-clean.jpg');
        const s3 = await fetch('https://productive-files-production.s3.eu-west-1.amazonaws.com', { method: 'POST', body: fd });
        console.log(`S3 upload: ${s3.status}`);
        const loc = s3.headers.get('Location') ?? `https://productive-files-production.s3.eu-west-1.amazonaws.com/${aws.key}`;
        const p = await req('PATCH', `/attachments/${aid}`, {
          data: { type: 'attachments', id: aid, attributes: { temp_url: loc } },
        });
        console.log(`PATCH temp_url: ${p.status}`);
        console.log(`✅ Check task for attachment: https://app.productive.io/${ORG_ID}/tasks/${taskId}`);
      }
    }
  }
  console.log('');

  // 4. Test attachment — try different attachable_types (old approach for comparison)
  for (const attachableType of ['comment']) {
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

    // Check task attachments before
    const taskBefore = await req('GET', `/tasks/${taskId}?include=attachments`);
    console.log(`  Task attachments before: ${JSON.stringify(taskBefore.json?.included?.filter(i => i.type === 'attachments')?.map(a => a.id))}`);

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

    // Check task attachments after
    const taskAfter = await req('GET', `/tasks/${taskId}?include=attachments`);
    console.log(`  Task attachments after:  ${JSON.stringify(taskAfter.json?.included?.filter(i => i.type === 'attachments')?.map(a => ({ id: a.id, name: a.attributes?.name })))}`);

    // Approach D-NEW: task_id attribute (from API docs!)
    console.log('Step 3d-NEW: PATCH attachment with task_id attribute...');
    const taskIdPatch = await req('PATCH', `/attachments/${attachmentId}`, {
      data: { type: 'attachments', id: attachmentId, attributes: { task_id: parseInt(taskId, 10) } },
    });
    console.log(`  task_id patch: ${taskIdPatch.status} → task_id=${taskIdPatch.json?.data?.attributes?.task_id}, attachable_id=${taskIdPatch.json?.data?.attributes?.attachable_id}`);
    if (!taskIdPatch.ok) console.log(`    ${JSON.stringify(taskIdPatch.json?.errors?.[0]).slice(0, 200)}`);

    // Also try creating attachment WITH task_id from the start
    console.log('Step 3e: Create attachment with task_id from the start...');
    const att2 = await req('POST', '/attachments', {
      data: {
        type: 'attachments',
        attributes: { name: 'screenshot2.jpg', content_type: 'image/jpeg', size: blob.length, task_id: parseInt(taskId, 10) },
      },
    });
    console.log(`  Create with task_id: ${att2.status} → task_id=${att2.json?.data?.attributes?.task_id} attachable_id=${att2.json?.data?.attributes?.attachable_id} attachable_type=${att2.json?.data?.attributes?.attachable_type}`);

    // Approach D: Different ways to set attachable_id
    console.log('Step 3d-D: Set attachable to task via attributes...');
    // Try string, int, relationship
    for (const body of [
      { data: { type: 'attachments', id: attachmentId, attributes: { attachable_type: 'task', attachable_id: taskId } } },
      { data: { type: 'attachments', id: attachmentId, attributes: { attachable_type: 'task', attachable_id: parseInt(taskId, 10) } } },
      { data: { type: 'attachments', id: attachmentId, relationships: { attachable: { data: { type: 'tasks', id: taskId } } } } },
    ]) {
      const ap = await req('PATCH', `/attachments/${attachmentId}`, body);
      const attrs = ap.json?.data?.attributes;
      console.log(`  body ${JSON.stringify(body).slice(0, 80)}: ${ap.status} → attachable_type=${attrs?.attachable_type} attachable_id=${attrs?.attachable_id}`);
    }

    // Check via multiple filter approaches
    for (const url of [
      `/attachments?filter[attachable_id]=${taskId}&filter[attachable_type]=task`,
      `/attachments?filter[task_id]=${taskId}`,
    ]) {
      const r = await req('GET', url);
      const items = r.json?.data;
      console.log(`  GET ...${url.slice(-40)}: ${r.status} count=${Array.isArray(items) ? items.length : 'N/A'} items=${JSON.stringify(items?.map(a => a.id))}`);
    }

    // Check attachment state
    const attState = await req('GET', `/attachments/${attachmentId}`);
    console.log(`  Attachment final state: ${JSON.stringify({ temp_url: !!attState.json?.data?.attributes?.temp_url, attachable_type: attState.json?.data?.attributes?.attachable_type, attachable_id: attState.json?.data?.attributes?.attachable_id })}`);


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

// STANDALONE TEST: Create plain comment, then PATCH with attachment
async function testCommentFlow() {
  console.log('\n=== COMMENT FLOW TEST ===');
  const API_TOKEN = '7e86d4d3-0b76-45c2-addc-5dab34247d46';
  const ORG_ID = '21562';
  const h = { 'X-Auth-Token': API_TOKEN, 'X-Organization-Id': ORG_ID, Accept: 'application/vnd.api+json', 'Content-Type': 'application/vnd.api+json' };
  const r = async (method, path, body) => {
    const res = await fetch(`https://api.productive.io/api/v2${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  };

  // Create a test task
  const proj = await r('GET', '/projects?filter[status]=1&page[size]=1&sort=name');
  const pid = proj.json?.data?.[0]?.id;
  const lists = await r('GET', `/task_lists?filter[project_id]=${pid}&filter[status]=1&page[size]=1`);
  const lid = lists.json?.data?.[0]?.id;
  const task = await r('POST', '/tasks', { data: { type: 'tasks', attributes: { title: '[VIR Test] Comment attach test' }, relationships: { project: { data: { type: 'projects', id: pid } }, task_list: { data: { type: 'task_lists', id: lid } } } } });
  const taskId = task.json?.data?.id;
  console.log(`Task: ${taskId}`);

  // Try creating a comment with different formats
  for (const body of [
    { data: { type: 'comments', attributes: { body: 'test', commentable_type: 'Task', commentable_id: parseInt(taskId) } } },
    { data: { type: 'comments', attributes: { body: 'test' }, relationships: { commentable: { data: { type: 'Task', id: taskId } } } } },
    { data: { type: 'comments', attributes: { body: 'test' }, relationships: { subject: { data: { type: 'Task', id: taskId } } } } },
    { data: { type: 'comments', attributes: { body: 'test', subject_type: 'Task', subject_id: parseInt(taskId) } } },
  ]) {
    const c = await r('POST', '/comments', body);
    const key = JSON.stringify(body).slice(0, 80);
    console.log(`  ${key}: ${c.status} ${c.ok ? '✅ id=' + c.json?.data?.id : '❌ ' + JSON.stringify(c.json?.errors?.[0]?.code)}`);
  }

  console.log(`\n  Task: https://app.productive.io/${ORG_ID}/tasks/${taskId}`);
}

testCommentFlow().catch(console.error);
