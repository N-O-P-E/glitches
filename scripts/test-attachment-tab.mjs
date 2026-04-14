#!/usr/bin/env node
/**
 * Focused test: does task_id at attachment creation put it in the Attachments tab?
 * Usage: PRODUCTIVE_TOKEN=xxx PRODUCTIVE_ORG_ID=xxx node scripts/test-attachment-tab.mjs
 */

const TOKEN = process.env.PRODUCTIVE_TOKEN ?? '';
const ORG_ID = process.env.PRODUCTIVE_ORG_ID ?? '';
const S3_BUCKET = 'https://productive-files-production.s3.eu-west-1.amazonaws.com';

// Minimal 1x1 red JPEG
const IMG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAARCAABAAEDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABgUEB/8QAIRAAAQMEAgMAAAAAAAAAAAAAAQIDBAUREiExQVH/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AqelrnVdJqrW3ZNQ5JkTGUbfZR2UpB4AA6ADoAAAAAB//2Q==',
  'base64',
);

const h = {
  'X-Auth-Token': TOKEN,
  'X-Organization-Id': ORG_ID,
  Accept: 'application/vnd.api+json',
  'Content-Type': 'application/vnd.api+json',
};

const api = async (method, path, body) => {
  const res = await fetch(`https://api.productive.io/api/v2${path}`, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
};

async function uploadAttachment(attrs) {
  // Step 1: Create attachment record
  const c = await api('POST', '/attachments', { data: { type: 'attachments', attributes: attrs } });
  if (!c.ok) {
    console.log(`  ❌ Create failed ${c.status}:`, JSON.stringify(c.json?.errors?.[0]).slice(0, 120));
    return null;
  }
  const id = c.json?.data?.id;
  const policy = c.json?.data?.attributes?.aws_policy;
  const attAttrs = c.json?.data?.attributes;
  console.log(`  Create 201 id=${id} attachable_type=${attAttrs?.attachable_type ?? 'null'} task_id=${attAttrs?.task_id ?? 'null'}`);
  if (!policy) { console.log('  ❌ No aws_policy'); return null; }

  // Step 2: S3 upload
  const fd = new FormData();
  Object.entries(policy).forEach(([k, v]) => { if (k !== 'file') fd.append(k, String(v)); });
  fd.append('file', new Blob([IMG], { type: attrs.content_type ?? 'image/jpeg' }), attrs.name);
  const s3 = await fetch(S3_BUCKET, { method: 'POST', body: fd });
  console.log(`  S3 upload ${s3.status}`);
  if (!s3.ok) { console.log('  ❌ S3 failed'); return null; }
  const loc = s3.headers.get('Location') ?? `${S3_BUCKET}/${policy.key}`;

  // Step 3: PATCH temp_url
  const p = await api('PATCH', `/attachments/${id}`, { data: { type: 'attachments', id, attributes: { temp_url: loc } } });
  console.log(`  PATCH temp_url ${p.status}${p.ok ? ' ✅' : ' ❌'}`);

  return id;
}

async function run() {
  console.log('=== Attachment Tab Test ===\n');

  // Get a project + task list
  const proj = await api('GET', '/projects?filter[status]=1&page[size]=1&sort=name');
  const pid = proj.json?.data?.[0]?.id;
  const tl = await api('GET', `/task_lists?filter[project_id]=${pid}&filter[status]=1&page[size]=1`);
  const lid = tl.json?.data?.[0]?.id;
  console.log(`Project: ${pid}, TaskList: ${lid}\n`);

  // Create test task
  const t = await api('POST', '/tasks', {
    data: {
      type: 'tasks',
      attributes: { title: '[VIR Attach-Tab Test] safe to delete' },
      relationships: {
        project: { data: { type: 'projects', id: pid } },
        task_list: { data: { type: 'task_lists', id: lid } },
      },
    },
  });
  const taskId = t.json?.data?.id;
  console.log(`Task: ${taskId}\n`);

  // ── Test A: task_id attribute at creation (no attachable_type) ──────────────
  console.log('── Test A: task_id at create (no attachable_type) ──');
  const idA = await uploadAttachment({
    name: 'test-a.jpg',
    content_type: 'image/jpeg',
    size: IMG.length,
    task_id: parseInt(taskId, 10),
  });

  // ── Test B: no task_id, no attachable_type (bare) ──────────────────────────
  console.log('\n── Test B: bare (no task_id, no attachable_type) ──');
  const idB = await uploadAttachment({
    name: 'test-b.jpg',
    content_type: 'image/jpeg',
    size: IMG.length,
  });
  if (idB) {
    // After upload, PATCH with task_id
    const pb = await api('PATCH', `/attachments/${idB}`, {
      data: { type: 'attachments', id: idB, attributes: { task_id: parseInt(taskId, 10) } },
    });
    console.log(`  PATCH task_id after upload: ${pb.status} attachable_type=${pb.json?.data?.attributes?.attachable_type ?? 'null'}`);
  }

  // ── Test C: comment flow (current impl — goes to Feed) ────────────────────
  console.log('\n── Test C: comment flow (current impl) ──');
  const idC = await uploadAttachment({
    name: 'test-c.jpg',
    content_type: 'image/jpeg',
    size: IMG.length,
    attachable_type: 'comment',
  });
  if (idC) {
    const cm = await api('POST', '/comments', {
      data: {
        type: 'comments',
        attributes: { body: 'VIR screenshot (comment flow)', task_id: parseInt(taskId, 10) },
        relationships: { attachments: { data: [{ type: 'attachments', id: idC }] } },
      },
    });
    console.log(`  Comment POST: ${cm.status}${cm.ok ? ' ✅' : ' ❌'}`);
  }

  // ── Check task attachments via relationship ────────────────────────────────
  console.log('\n── Verifying: GET task with included attachments ──');
  const check = await api('GET', `/tasks/${taskId}?include=attachments`);
  const included = check.json?.included?.filter(i => i.type === 'attachments') ?? [];
  console.log(`  Task attachments included: ${included.length}`);
  included.forEach(a => console.log(`    id=${a.id} name=${a.attributes?.name}`));

  // Also check via filter
  const fa = await api('GET', `/attachments?filter[task_id]=${taskId}`);
  console.log(`  GET /attachments?filter[task_id]=${taskId}: ${fa.status} count=${fa.json?.data?.length ?? 0}`);
  (fa.json?.data ?? []).forEach(a => console.log(`    id=${a.id} name=${a.attributes?.name} attachable_type=${a.attributes?.attachable_type}`));

  console.log(`\n🔗 Check: https://app.productive.io/${ORG_ID}/tasks/${taskId}`);
  console.log('   → Open task and check both Feed and Attachments tab');
  console.log(`   → Test A id=${idA} (task_id at create)`);
  console.log(`   → Test B id=${idB} (bare + PATCH task_id)`);
  console.log(`   → Test C id=${idC} (comment flow)`);
}

run().catch(err => { console.error('Fatal:', err); process.exit(1); });
