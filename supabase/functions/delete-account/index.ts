// supabase/functions/delete-account/index.ts
//
// Supabase Edge Function (Deno) – permanently deletes the calling user's account.
//
// Uses the built-in SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY secrets.
//
// Flow:
//   1. Verify the caller's Supabase JWT.
//   2. Remove the user's uploaded media from Storage (post-media, story-media, chat-media).
//   3. Delete the profile row (cascades to posts, comments, likes, follows, stories,
//      chat memberships, chat messages, voice spaces, calls, ...).
//   4. Delete the auth user.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const STORAGE_BATCH_SIZE = 100;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type StoredFile = { bucket: string; path: string };

function addFile(files: Map<string, Set<string>>, file: StoredFile) {
  if (!file.bucket || !file.path) {
    return;
  }

  const paths = files.get(file.bucket) ?? new Set<string>();
  paths.add(file.path);
  files.set(file.bucket, paths);
}

async function listFolder(admin: SupabaseClient, bucket: string, folder: string) {
  const paths: string[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await admin.storage
      .from(bucket)
      .list(folder, { limit: STORAGE_BATCH_SIZE, offset });

    if (error || !data?.length) {
      break;
    }

    for (const item of data) {
      // Folders come back with a null id; media is stored flat under the user folder.
      if (item.id) {
        paths.push(`${folder}/${item.name}`);
      }
    }

    if (data.length < STORAGE_BATCH_SIZE) {
      break;
    }

    offset += STORAGE_BATCH_SIZE;
  }

  return paths;
}

async function collectStorageFiles(admin: SupabaseClient, userId: string) {
  const files = new Map<string, Set<string>>();

  const { data: posts } = await admin
    .from('posts')
    .select('image_bucket, image_path')
    .eq('user_id', userId)
    .not('image_path', 'is', null);

  for (const post of posts ?? []) {
    addFile(files, { bucket: post.image_bucket ?? 'post-media', path: post.image_path });
  }

  const { data: stories } = await admin
    .from('stories')
    .select('image_bucket, image_path')
    .eq('user_id', userId)
    .not('image_path', 'is', null);

  for (const story of stories ?? []) {
    addFile(files, { bucket: story.image_bucket ?? 'story-media', path: story.image_path });
  }

  // Messages the user sent, plus every message in threads they created
  // (those threads are removed by the cascade, so their media would be orphaned).
  const { data: ownedThreads } = await admin
    .from('chat_threads')
    .select('id')
    .eq('created_by', userId);

  const ownedThreadIds = (ownedThreads ?? []).map((thread) => thread.id as string);

  const messageQuery = admin
    .from('chat_messages')
    .select('media_bucket, media_path')
    .not('media_path', 'is', null);

  const { data: messages } = ownedThreadIds.length
    ? await messageQuery.or(`sender_id.eq.${userId},thread_id.in.(${ownedThreadIds.join(',')})`)
    : await messageQuery.eq('sender_id', userId);

  for (const message of messages ?? []) {
    addFile(files, { bucket: message.media_bucket ?? 'chat-media', path: message.media_path });
  }

  for (const bucket of ['post-media', 'story-media']) {
    for (const path of await listFolder(admin, bucket, userId)) {
      addFile(files, { bucket, path });
    }
  }

  return files;
}

async function removeStorageFiles(admin: SupabaseClient, files: Map<string, Set<string>>) {
  for (const [bucket, pathSet] of files) {
    const paths = [...pathSet];

    for (let i = 0; i < paths.length; i += STORAGE_BATCH_SIZE) {
      const batch = paths.slice(i, i + STORAGE_BATCH_SIZE);
      const { error } = await admin.storage.from(bucket).remove(batch);

      if (error) {
        // Media cleanup must not block account deletion.
        console.error(`[delete-account] Failed to remove files from ${bucket}:`, error.message);
      }
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'Missing Authorization header' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!serviceRoleKey) {
      return json({ error: 'Account deletion is not configured.' }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const jwt = authHeader.replace(/^Bearer\s+/i, '');
    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(jwt);

    if (authError || !user) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const userId = user.id;
    console.log(`[delete-account] Deleting account ${userId}`);

    const files = await collectStorageFiles(admin, userId);
    await removeStorageFiles(admin, files);

    const { error: profileError } = await admin.from('profiles').delete().eq('id', userId);
    if (profileError) {
      console.error('[delete-account] Profile delete failed:', profileError.message);
      return json({ error: 'Could not delete your profile data. Please try again.' }, 500);
    }

    const { error: deleteUserError } = await admin.auth.admin.deleteUser(userId);
    if (deleteUserError) {
      console.error('[delete-account] Auth user delete failed:', deleteUserError.message);
      return json({ error: 'Could not delete your login. Please try again.' }, 500);
    }

    return json({ ok: true }, 200);
  } catch (err) {
    console.error('[delete-account] error:', err);
    return json({ error: 'Something went wrong while deleting your account.' }, 500);
  }
});
