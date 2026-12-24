import { encodeLocationMessage } from "@/lib/chat-location";
import { MOCK_VIEWER_ID } from "@/lib/mock-messaging-config";
import type {
  ChatMessageRecord,
  ContactMatch,
  DirectoryPerson,
  InboxThread,
  SyncedContactPayload,
  ThreadDetail,
} from "@/types/messaging";

export const MOCK_THREAD_COUNT = 40;
export const MOCK_MESSAGES_PER_THREAD = 500;
export const MOCK_MESSAGES_PAGE_SIZE = 30;

type MockStore = {
  initialized: boolean;
  viewerId: string;
  threads: InboxThread[];
  people: DirectoryPerson[];
  messagesByThread: Map<string, ChatMessageRecord[]>;
  contactMatches: ContactMatch[];
  inboxListeners: Set<() => void>;
  threadListeners: Map<string, Set<() => void>>;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function rnd() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "Aarav", "Ananya", "Rohan", "Priya", "Aditya", "Sneha", "Kabir", "Ishita",
  "Arjun", "Meera", "Vivaan", "Nitya", "Reyansh", "Diya", "Aryan", "Kavya",
  "Shaurya", "Tanvi", "Vihaan", "Sanya", "Riya", "Aarohi", "Yash", "Gauri",
  "Dev", "Anika", "Ishaan", "Jhanvi", "Krishna", "Mishka", "Navya", "Ojas",
  "Pari", "Rudra", "Saisha", "Tara", "Uday", "Vaanya", "Zoya", "Harsh", "Ira",
  "Jai", "Kiara", "Laksh", "Myra", "Nakul", "Oviya", "Prisha", "Riyaan", "Sai",
];

const LAST_NAMES = [
  "Sharma", "Patel", "Verma", "Gupta", "Iyengar", "Reddy", "Nair", "Menon",
  "Kapoor", "Malhotra", "Joshi", "Deshmukh", "Kulkarni", "Chatterjee",
  "Bhattacharya", "Tandon", "Mehta", "Saxena", "Bose", "Chopra", "D'Souza",
  "Fernandes", "Gowda", "Hegde", "Kaur", "Lal", "Mukherjee", "Natarajan",
  "Rajagopalan", "Srinivasan", "Subramaniam", "Thakur", "Uppal", "Vaidya",
  "Wadhwa",
];

const MESSAGE_LINES = [
  "Hey! Did you get my last message?",
  "That sounds great. Let's follow up tomorrow.",
  "I've pushed the changes — try refreshing and let me know.",
  "The demo build is up on TestFlight if you want to check it.",
  "What time works best for you this week?",
  "Loved the new dark palette. It feels calmer.",
  "The spacing in the composer is finally right. Huge difference.",
  "Do you want to pair on this later?",
  "Shipped. Two screens, one coffee, zero regrets.",
  "Yeah that's exactly what I meant. Clean and minimal.",
  "Just landed. Will send the update once I'm at my desk.",
  "Reviewing the interaction spec now — will comment shortly.",
  "Can you take a quick look before I merge?",
  "The mockup looks 90% there. Just tighten the header.",
  "We should move this to a call — too much to type.",
  "Ah, got it. That context changes everything.",
  "Testing unread states and notification badges today.",
  "That's a clever workaround. I'll adopt it.",
  "Remind me to update the runbook when we wrap up.",
  "Fresh build is ready whenever you are.",
  "No rush, but I'd love your feedback on the onboarding flow.",
  "The timestamps and delivery ticks look polished now.",
  "Really happy with how the message bubbles turned out.",
  "I'll be online after 6 pm if you want to sync.",
  "Sounds good. Let's revisit the plan on Monday.",
  "Just to be clear: I meant the green accent, not the teal one.",
  "Longer message coming up to test multiline rendering, justification, and how the bubble wraps really long sentences that keep going past the typical one-liner length on a phone screen.",
  "The keyboard handling was the trickiest part — avoiding the composer overlap took a full evening of fiddling.",
  "Added a couple of edge cases around optimistic sending so the sent message does not flicker when the server confirms it.",
  "If you scroll up while messages stream in, it should stay put instead of yanking you to the bottom.",
  "Emoji support is basic but works: 🎉🚀🔥💯✨",
  "Even with the lag spikes the conversation stays readable. Good enough to ship the next cut.",
];

const LOCATIONS: Array<[number, number, string]> = [
  [19.076, 72.8777, "Mumbai"],
  [28.6139, 77.209, "New Delhi"],
  [12.9716, 77.5946, "Bengaluru"],
  [13.0827, 80.2707, "Chennai"],
  [22.5726, 88.3639, "Kolkata"],
  [30.7333, 76.7794, "Chandigarh"],
];

function daysAgo(days: number) {
  return Date.now() - days * 24 * 3600 * 1000;
}

function pickMany<T>(rnd: () => number, items: T[], count: number) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

function makeBody(rnd: () => number, peerId: string) {
  const roll = rnd();
  if (roll < 0.03) {
    const location = LOCATIONS[Math.floor(rnd() * LOCATIONS.length)];
    return encodeLocationMessage({
      latitude: location[0],
      longitude: location[1],
      label: location[2],
      address: `Approx ${location[2]} · India`,
    });
  }
  if (roll < 0.12) {
    return MESSAGE_LINES[Math.floor(rnd() * MESSAGE_LINES.length)];
  }
  const line = MESSAGE_LINES[Math.floor(rnd() * MESSAGE_LINES.length)];
  return `@${peerId} — ${line}`;
}

function buildThread(
  index: number,
  rnd: () => number,
  viewerId: string,
): { thread: InboxThread; person: DirectoryPerson; peerId: string } {
  const peerId = `mock-user-${index}`;
  const fullName = `${FIRST_NAMES[Math.floor(rnd() * FIRST_NAMES.length)]} ${
    LAST_NAMES[Math.floor(rnd() * LAST_NAMES.length)]
  }`;
  const username = `${fullName.toLowerCase().replace(/[^a-z]/g, "")}${Math.floor(
    rnd() * 9999,
  )}`;
  const avatarRoll = rnd();
  const avatarPath =
    avatarRoll < 0.7 ? `https://i.pravatar.cc/160?img=${index + 1}` : null;
  const threadId = `mock-thread-${index}`;
  const threadKind = rnd() < 0.5 ? "mutual_follow" : "contact";
  const isContact = threadKind === "contact" || rnd() < 0.4;
  const isMutualFollow = threadKind === "mutual_follow";
  const followedBy = rnd() < 0.5;
  const isFavourite = rnd() < 0.2;
  const unreadCount = isFavourite ? 0 : Math.floor(rnd() * 9);

  const person: DirectoryPerson = {
    profile_id: peerId,
    full_name: fullName,
    username,
    avatar_path: avatarPath,
    is_following: isMutualFollow,
    followed_by: followedBy,
    is_mutual_follow: isMutualFollow,
    is_contact: isContact,
    existing_thread_id: threadId,
  };

  const thread: InboxThread = {
    thread_id: threadId,
    thread_kind: threadKind,
    last_message_preview: null,
    last_message_at: null,
    last_message_sender_id: null,
    unread_count: unreadCount,
    peer_id: peerId,
    peer_name: fullName,
    peer_username: username,
    peer_avatar_path: avatarPath,
    is_contact: isContact,
    is_mutual_follow: isMutualFollow,
    followed_by: followedBy,
    is_favourite: isFavourite,
  };

  return { thread, person, peerId };
}

function buildMessages(
  threadId: string,
  peerId: string,
  viewerId: string,
  rnd: () => number,
): ChatMessageRecord[] {
  const messages: ChatMessageRecord[] = [];
  const spanMs = 60 * 24 * 3600 * 1000;
  let cursor = daysAgo(60);

  for (let k = 0; k < MOCK_MESSAGES_PER_THREAD; k++) {
    const senderId = k % 3 === 0 ? peerId : viewerId;
    cursor += (spanMs / MOCK_MESSAGES_PER_THREAD) * (0.55 + rnd() * 0.9);
    const created = new Date(Math.floor(cursor)).toISOString();

    messages.push({
      id: `${threadId}-m${k}`,
      thread_id: threadId,
      sender_id: senderId,
      body: makeBody(rnd, peerId),
      media_path: null,
      media_bucket: null,
      media_mime_type: null,
      created_at: created,
      delivered_at: created,
      reply_to_message_id: null,
      deleted_at: null,
      deleted_by: null,
    });
  }

  return messages;
}

let store: MockStore | null = null;

function createStore(viewerId: string): MockStore {
  const rnd = mulberry32(20260915);
  const threads: InboxThread[] = [];
  const people: DirectoryPerson[] = [];
  const messagesByThread = new Map<string, ChatMessageRecord[]>();

  for (let i = 0; i < MOCK_THREAD_COUNT; i++) {
    const { thread, person, peerId } = buildThread(i, rnd, viewerId);
    const messages = buildMessages(thread.thread_id, peerId, viewerId, rnd);
    const last = messages[messages.length - 1];
    thread.last_message_preview = last.body;
    thread.last_message_at = last.created_at;
    thread.last_message_sender_id = last.sender_id;

    threads.push(thread);
    people.push(person);
    messagesByThread.set(thread.thread_id, messages);
  }

  const extraCount = 20;
  for (let i = 0; i < extraCount; i++) {
    const fullName = `${FIRST_NAMES[Math.floor(rnd() * FIRST_NAMES.length)]} ${
      LAST_NAMES[Math.floor(rnd() * LAST_NAMES.length)]
    }`;
    const username = `${fullName.toLowerCase().replace(/[^a-z]/g, "")}${Math.floor(
      rnd() * 9999,
    )}`;
    const peerId = `mock-user-${MOCK_THREAD_COUNT + i}`;

    people.push({
      profile_id: peerId,
      full_name: fullName,
      username,
      avatar_path:
        rnd() < 0.5 ? `https://i.pravatar.cc/160?img=${MOCK_THREAD_COUNT + i}` : null,
      is_following: rnd() < 0.5,
      followed_by: rnd() < 0.5,
      is_mutual_follow: rnd() < 0.3,
      is_contact: false,
      existing_thread_id: null,
    });
  }

  const contactMatches: ContactMatch[] = people
    .filter((person, index) => person.is_contact && index < MOCK_THREAD_COUNT)
    .slice(0, 28)
    .map((person, index) => ({
      profile_id: person.profile_id,
      full_name: person.full_name,
      username: person.username,
      avatar_path: person.avatar_path,
      contact_name: person.full_name,
      phone_last4: String(1000 + index),
      existing_thread_id: person.existing_thread_id,
      is_mutual_follow: person.is_mutual_follow,
    }));

  return {
    initialized: true,
    viewerId,
    threads,
    people,
    messagesByThread,
    contactMatches,
    inboxListeners: new Set(),
    threadListeners: new Map(),
  };
}

export function initMockStore(viewerId: string) {
  if (!store) {
    store = createStore(viewerId);
  }
  return store;
}

export function getMockStore() {
  if (!store) {
    store = createStore(MOCK_VIEWER_ID);
  }
  return store;
}

export function notifyInbox() {
  getMockStore().inboxListeners.forEach((listener) => listener());
}

export function notifyThread(threadId: string) {
  getMockStore().threadListeners.get(threadId)?.forEach((listener) => listener());
}

function makeMessage(
  threadId: string,
  senderId: string,
  body: string,
): ChatMessageRecord {
  const createdAt = new Date().toISOString();
  return {
    id: `mock-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    thread_id: threadId,
    sender_id: senderId,
    body,
    media_path: null,
    media_bucket: null,
    media_mime_type: null,
    created_at: createdAt,
    delivered_at: createdAt,
    reply_to_message_id: null,
    deleted_at: null,
    deleted_by: null,
  };
}

export function appendMockUserMessage(threadId: string, body: string) {
  const current = getMockStore();
  const thread = current.threads.find((t) => t.thread_id === threadId);
  const message = makeMessage(threadId, current.viewerId, body);

  const list = current.messagesByThread.get(threadId) ?? [];
  list.push(message);
  current.messagesByThread.set(threadId, list);

  if (thread) {
    thread.last_message_preview = body;
    thread.last_message_at = message.created_at;
    thread.last_message_sender_id = message.sender_id;
  }

  scheduleMockPeerReply(threadId, thread?.peer_id ?? current.viewerId);
  return message;
}

function scheduleMockPeerReply(threadId: string, peerId: string) {
  const delay = 1200 + Math.floor(Math.random() * 1300);
  setTimeout(() => {
    const current = getMockStore();
    const thread = current.threads.find((t) => t.thread_id === threadId);
    const peerSender = thread?.peer_id ?? peerId;
    const reply = MESSAGE_LINES[Math.floor(Math.random() * MESSAGE_LINES.length)];
    const message = makeMessage(threadId, peerSender, reply);

    const list = current.messagesByThread.get(threadId) ?? [];
    list.push(message);
    current.messagesByThread.set(threadId, list);

    if (thread) {
      thread.last_message_preview = reply;
      thread.last_message_at = message.created_at;
      thread.last_message_sender_id = peerSender;
    }

    notifyThread(threadId);
    notifyInbox();
  }, delay);
}

export function editMockMessage(messageId: string, body: string) {
  const current = getMockStore();
  for (const list of current.messagesByThread.values()) {
    const message = list.find((m) => m.id === messageId);
    if (message) {
      message.body = body;
      return;
    }
  }
  throw new Error("Unable to edit this message.");
}

export function deleteMockMessageForEveryone(messageId: string) {
  const current = getMockStore();
  for (const list of current.messagesByThread.values()) {
    const message = list.find((m) => m.id === messageId);
    if (message) {
      message.deleted_at = new Date().toISOString();
      message.deleted_by = message.sender_id;
      return;
    }
  }
  throw new Error("Unable to delete this message.");
}

export function mockThreadDetail(threadId: string): ThreadDetail | null {
  const current = getMockStore();
  const thread = current.threads.find((t) => t.thread_id === threadId);
  if (!thread) {
    return null;
  }
  const lastMessage = current.messagesByThread.get(threadId)?.at(-1);
  return {
    thread_id: thread.thread_id,
    thread_kind: thread.thread_kind,
    peer_id: thread.peer_id,
    peer_name: thread.peer_name,
    peer_username: thread.peer_username,
    peer_avatar_path: thread.peer_avatar_path,
    is_contact: thread.is_contact,
    is_mutual_follow: thread.is_mutual_follow,
    can_message: true,
    peer_last_read_at: lastMessage?.created_at ?? null,
    peer_last_seen_at: lastMessage?.created_at ?? null,
  };
}

export function upsertMockThread(peerId: string) {
  const current = getMockStore();
  const existing = current.threads.find((t) => t.peer_id === peerId);
  if (existing) {
    return existing.thread_id;
  }

  const person = current.people.find((p) => p.profile_id === peerId);
  const threadId = `mock-thread-new-${peerId}`;
  const thread: InboxThread = {
    thread_id: threadId,
    thread_kind: person?.is_mutual_follow ? "mutual_follow" : "contact",
    last_message_preview: null,
    last_message_at: null,
    last_message_sender_id: null,
    unread_count: 0,
    peer_id: peerId,
    peer_name: person?.full_name ?? "New User",
    peer_username: person?.username ?? peerId,
    peer_avatar_path: person?.avatar_path ?? null,
    is_contact: person?.is_contact ?? false,
    is_mutual_follow: person?.is_mutual_follow ?? false,
    followed_by: person?.followed_by ?? false,
    is_favourite: false,
  };

  current.threads.push(thread);
  current.messagesByThread.set(threadId, []);
  return threadId;
}