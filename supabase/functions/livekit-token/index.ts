// supabase/functions/livekit-token/index.ts
//
// Supabase Edge Function (Deno) – generates a LiveKit access token.
//
// Required Edge Function secrets (set via `supabase secrets set`):
//   LIVEKIT_API_KEY     – LiveKit project API key
//   LIVEKIT_API_SECRET  – LiveKit project API secret
//
// Request body (JSON):
//   { space_id?: string, call_id?: string }
//   (Pass either space_id for voice spaces or call_id for 1-to-1 calls)
//
// The caller's Supabase JWT is validated; their user ID becomes the participant identity.

import { AccessToken } from 'npm:livekit-server-sdk@2';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  console.log(`[livekit-token] Received ${req.method} request to ${req.url}`);

  if (req.method === 'GET') {
    return new Response(JSON.stringify({ status: 'ok', message: 'LiveKit Token Function is alive' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // ── Auth: validate the caller's Supabase JWT ───────────────────────────
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      console.error('DEBUG: Missing Authorization header');
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Use Service Role key to initialize the internal client for verification
    // This avoids issues with anon key permissions
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Extract token (remove 'Bearer ' prefix)
    const jwtToken = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(jwtToken);
    
    if (authError || !user) {
      console.error('DEBUG: Auth error or user not found:', authError?.message);
      return new Response(JSON.stringify({ error: 'Unauthorized', details: authError?.message }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('DEBUG: User authenticated:', user.id);

    // ── Parse body: accept either space_id or call_id ─────────────────────
    const { space_id, call_id } = await req.json();
    const roomId = call_id || space_id;
    
    if (!roomId) {
      return new Response(JSON.stringify({ error: 'Missing space_id or call_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 1-to-1 calls: only caller/callee may join while ringing or active
    if (call_id) {
      const { data: callRow, error: callRowErr } = await supabaseClient
        .from('voice_calls')
        .select('caller_id, callee_id, status')
        .eq('id', call_id)
        .maybeSingle();

      if (callRowErr || !callRow) {
        return new Response(JSON.stringify({ error: 'Call not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (callRow.caller_id !== user.id && callRow.callee_id !== user.id) {
        return new Response(JSON.stringify({ error: 'Not a participant in this call' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (callRow.status !== 'ringing' && callRow.status !== 'active') {
        return new Response(JSON.stringify({ error: 'Call is no longer joinable' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // ── Generate LiveKit token ─────────────────────────────────────────────
    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');

    if (!apiKey || !apiSecret) {
      return new Response(JSON.stringify({ error: 'LiveKit credentials not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      // Token valid for 2 hours
      ttl: 7200,
    });

    at.addGrant({
      roomJoin: true,
      room: roomId,    // LiveKit room name = Supabase space ID or call ID
      canPublish: true,  // User can publish audio; mute logic handled client-side
      canSubscribe: true,
    });

    const token = await at.toJwt();
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    if (!livekitUrl) {
      return new Response(JSON.stringify({ error: 'LIVEKIT_URL not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ token, url: livekitUrl }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('livekit-token error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
