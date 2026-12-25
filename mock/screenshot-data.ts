import type {
  AuthProfile,
  ChatMessageRecord,
  ContactMatch,
  DirectoryPerson,
  InboxThread,
  ThreadDetail,
} from "@/types/messaging";
import type { Post, PostComment } from "@/types/posts";
import type { Story } from "@/types/stories";
import type { VoiceSpaceWithHost } from "@/types/voice-space";

const unsplash = (id: string, width = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60 * 1000).toISOString();

export const SCREENSHOT_VIEWER_ID = "shot-viewer";

type ShotPerson = {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  verified?: boolean;
};

const people: Record<string, ShotPerson> = {
  maya: { id: "shot-maya", name: "Maya Brooks", handle: "mayabrooks", avatar: unsplash("photo-1494790108377-be9c29b29330", 320) },
  daniel: { id: "shot-daniel", name: "Daniel Kim", handle: "danielkim", avatar: unsplash("photo-1507003211169-0a1dd7228f2d", 320), verified: true },
  sofia: { id: "shot-sofia", name: "Sofia Martinez", handle: "sofiam", avatar: unsplash("photo-1438761681033-6461ffad8d80", 320) },
  james: { id: "shot-james", name: "James Carter", handle: "jcarter", avatar: unsplash("photo-1500648767791-00dcc994a43e", 320) },
  priya: { id: "shot-priya", name: "Priya Shah", handle: "priyashah", avatar: unsplash("photo-1534528741775-53994a69daeb", 320), verified: true },
  ethan: { id: "shot-ethan", name: "Ethan Walker", handle: "ethanw", avatar: unsplash("photo-1506794778202-cad84cf45f1d", 320) },
  olivia: { id: "shot-olivia", name: "Olivia Chen", handle: "oliviachen", avatar: unsplash("photo-1544005313-94ddf0286df2", 320) },
  lucas: { id: "shot-lucas", name: "Lucas Reed", handle: "lucasreed", avatar: unsplash("photo-1472099645785-5658abf4ff4e", 320) },
};

export const screenshotProfile: AuthProfile = {
  id: SCREENSHOT_VIEWER_ID,
  full_name: "Alex Morgan",
  username: "alexmorgan",
  phone_number: null,
  phone_last4: null,
  avatar_path: unsplash("photo-1539571696357-5a69c17a67c6", 320),
  bio: "Curious mind. Reading, writing and talking about ideas that matter.",
  onboarded_at: minutesAgo(60 * 24 * 90),
  terms_accepted_at: minutesAgo(60 * 24 * 90),
  created_at: "2026-03-12T10:00:00.000Z",
  updated_at: minutesAgo(60),
};

export const screenshotFollowCounts = { followers: 1284, following: 312 };

function author(person: ShotPerson) {
  return {
    id: person.id,
    name: person.name,
    handle: `@${person.handle}`,
    avatar: person.avatar,
    verified: person.verified ?? false,
  };
}

function makePost(
  id: string,
  person: ShotPerson,
  timestamp: string,
  content: string,
  stats: { likes: number; comments: number; shares: number },
  image?: string,
  extra: Partial<Post> = {},
): Post {
  return {
    id,
    userId: person.id,
    timestamp,
    content,
    image,
    likes: stats.likes,
    comments: stats.comments,
    shares: stats.shares,
    repostCount: stats.shares,
    createdAt: minutesAgo(5),
    author: author(person),
    ...extra,
  };
}

export const screenshotPosts: Post[] = [
  makePost(
    "shot-p1",
    people.priya,
    "4m",
    "Finished \"Thinking, Fast and Slow\" this weekend. The idea that our gut and our reasoning run on two different systems changed how I make decisions. What book rewired your thinking?",
    { likes: 842, comments: 126, shares: 58 },
    unsplash("photo-1512820790803-83ca734da794"),
    { liked: true },
  ),
  makePost(
    "shot-p2",
    people.daniel,
    "18m",
    "Morning walk, no phone, no podcast. Just thoughts. Best 30 minutes of my day.",
    { likes: 516, comments: 42, shares: 19 },
    unsplash("photo-1506905925346-21bda4d32df4"),
  ),
  makePost(
    "shot-p3",
    people.sofia,
    "45m",
    "Hot take: the best way to learn something is to try explaining it to a friend. You find the gaps in your understanding instantly.",
    { likes: 1290, comments: 203, shares: 87 },
  ),
  makePost(
    "shot-p4",
    people.james,
    "1h",
    "Our study group meets every Thursday at the city library. Philosophy this month: Stoicism and modern life. Everyone is welcome.",
    { likes: 377, comments: 31, shares: 24 },
    unsplash("photo-1481627834876-b7833e8f5570"),
  ),
  makePost(
    "shot-p5",
    people.olivia,
    "2h",
    "Coffee, a notebook and a quiet corner. Writing 500 words a day for 30 days. Day 12 and still going.",
    { likes: 689, comments: 57, shares: 12 },
    unsplash("photo-1495474472287-4d71bcdd2085"),
    { liked: true },
  ),
  makePost(
    "shot-p6",
    people.ethan,
    "3h",
    "Curiosity is a skill. The more questions you ask, the better you get at asking the right ones.",
    { likes: 954, comments: 88, shares: 61 },
  ),
  makePost(
    "shot-p7",
    people.maya,
    "5h",
    "Sunset after a long day of reading. Some places just make you think more clearly.",
    { likes: 1430, comments: 97, shares: 45 },
    unsplash("photo-1501785888041-af3ef285b470"),
  ),
];

export const screenshotFollowingIds = [
  people.priya.id,
  people.daniel.id,
  people.sofia.id,
  people.olivia.id,
  people.maya.id,
];

function comment(
  id: string,
  postId: string,
  person: ShotPerson,
  timestamp: string,
  content: string,
  likes: number,
  children: PostComment[] = [],
): PostComment {
  return {
    id,
    postId,
    userId: person.id,
    parentCommentId: null,
    timestamp,
    content,
    likes,
    author: { id: person.id, name: person.name, handle: `@${person.handle}`, avatar: person.avatar },
    children,
  };
}

const defaultComments = (postId: string): PostComment[] => [
  comment("c1", postId, people.daniel, "3m", "This one completely changed how I think about first impressions.", 48, [
    {
      ...comment("c1-1", postId, people.priya, "2m", "Same here! The chapter on anchoring is wild.", 21),
      parentCommentId: "c1",
    },
  ]),
  comment("c2", postId, people.sofia, "2m", "Adding it to my list. Have you read \"Atomic Habits\"? Pairs really well with it.", 33),
  comment("c3", postId, people.lucas, "1m", "\"Sapiens\" did that for me. Made me see history completely differently.", 27),
  comment("c4", postId, people.olivia, "now", "Love this thread. So many great recommendations here.", 12),
];

export function getScreenshotComments(postId: string) {
  return defaultComments(postId);
}

const storyImages = [
  "photo-1469474968028-56623f02e42e",
  "photo-1441974231531-c6227db76b6e",
  "photo-1503676260728-1c00da094a0b",
  "photo-1516321318423-f06f85e504b3",
  "photo-1524758631624-e2822e304c36",
  "photo-1498050108023-c5249f4df085",
];

export const screenshotStories: Story[] = [
  people.priya,
  people.daniel,
  people.sofia,
  people.olivia,
  people.james,
  people.ethan,
].map((person, index) => ({
  id: `shot-story-${index + 1}`,
  user_id: person.id,
  image_path: storyImages[index],
  image_bucket: "story-media",
  expires_at: minutesAgo(-60 * 12),
  created_at: minutesAgo(20 + index * 35),
  profiles: { full_name: person.name, avatar_path: person.avatar },
  image_url: unsplash(storyImages[index], 1080),
}));

type ThreadSeed = {
  person: ShotPerson;
  preview: string;
  minutes: number;
  unread: number;
  fromViewer: boolean;
  favourite?: boolean;
};

const threadSeeds: ThreadSeed[] = [
  { person: people.priya, preview: "Yes! Let's meet at the library at 6 \u{1F4DA}", minutes: 2, unread: 2, fromViewer: false, favourite: true },
  { person: people.daniel, preview: "That podcast episode was so good", minutes: 14, unread: 0, fromViewer: true },
  { person: people.sofia, preview: "Can you send me the notes from today?", minutes: 38, unread: 1, fromViewer: false },
  { person: people.olivia, preview: "Day 12 done. Thanks for keeping me going!", minutes: 75, unread: 0, fromViewer: false, favourite: true },
  { person: people.james, preview: "See you Thursday at the study group", minutes: 180, unread: 0, fromViewer: true },
  { person: people.ethan, preview: "Haha exactly what I was thinking", minutes: 320, unread: 0, fromViewer: false },
  { person: people.maya, preview: "Sending you the book list now", minutes: 60 * 26, unread: 0, fromViewer: true },
];

export const screenshotThreads: InboxThread[] = threadSeeds.map((seed) => ({
  thread_id: `thread-${seed.person.id}`,
  thread_kind: "mutual_follow",
  last_message_preview: seed.preview,
  last_message_at: minutesAgo(seed.minutes),
  last_message_sender_id: seed.fromViewer ? SCREENSHOT_VIEWER_ID : seed.person.id,
  last_message_delivered_at: minutesAgo(seed.minutes),
  peer_last_read_at: seed.fromViewer ? minutesAgo(seed.minutes - 1) : null,
  unread_count: seed.unread,
  peer_id: seed.person.id,
  peer_name: seed.person.name,
  peer_username: seed.person.handle,
  peer_avatar_path: seed.person.avatar,
  contact_label: null,
  is_contact: false,
  is_mutual_follow: true,
  followed_by: true,
  is_favourite: seed.favourite ?? false,
}));

export const screenshotOnlineIds = new Set([people.priya.id, people.sofia.id, people.daniel.id]);

export const screenshotDirectory: DirectoryPerson[] = [];
export const screenshotContactMatches: ContactMatch[] = [];

export function getScreenshotThreadDetail(threadId: string): ThreadDetail | null {
  const thread = screenshotThreads.find((item) => item.thread_id === threadId) ?? screenshotThreads[0];

  return {
    thread_id: thread.thread_id,
    thread_kind: thread.thread_kind,
    peer_id: thread.peer_id,
    peer_name: thread.peer_name,
    peer_username: thread.peer_username,
    peer_avatar_path: thread.peer_avatar_path,
    is_contact: false,
    is_mutual_follow: true,
    can_message: true,
    peer_last_read_at: minutesAgo(1),
    peer_last_seen_at: minutesAgo(1),
  };
}

const chatScript: Array<{ fromViewer: boolean; body: string; minutes: number }> = [
  { fromViewer: false, body: "Hey! Did you finish the chapter on decision making?", minutes: 42 },
  { fromViewer: true, body: "Just did. The part about anchoring blew my mind", minutes: 40 },
  { fromViewer: false, body: "Right?? I keep noticing it everywhere now. Prices, negotiations, even first impressions", minutes: 38 },
  { fromViewer: true, body: "Same. I want to talk about it with the whole group", minutes: 35 },
  { fromViewer: false, body: "We should do a session on it this week", minutes: 33 },
  { fromViewer: true, body: "Love that idea. I can prepare a few discussion questions", minutes: 30 },
  { fromViewer: false, body: "Perfect, I'll bring the snacks \u{1F604}", minutes: 28 },
  { fromViewer: true, body: "Deal. Thursday works for you?", minutes: 12 },
  { fromViewer: false, body: "Thursday is great", minutes: 4 },
  { fromViewer: false, body: "Yes! Let's meet at the library at 6 \u{1F4DA}", minutes: 2 },
];

export function getScreenshotMessages(threadId: string): ChatMessageRecord[] {
  const detail = getScreenshotThreadDetail(threadId);
  const peerId = detail?.peer_id ?? people.priya.id;

  return chatScript.map((line, index) => ({
    id: `${threadId}-m${index + 1}`,
    thread_id: threadId,
    sender_id: line.fromViewer ? SCREENSHOT_VIEWER_ID : peerId,
    body: line.body,
    media_path: null,
    media_bucket: null,
    media_mime_type: null,
    created_at: minutesAgo(line.minutes),
    delivered_at: minutesAgo(line.minutes),
    reply_to_message_id: null,
    deleted_at: null,
    deleted_by: null,
    media_url: null,
  }));
}

const space = (
  id: string,
  host: ShotPerson,
  title: string,
  participantCount: number,
  startedMinutesAgo: number,
): VoiceSpaceWithHost => ({
  id,
  host_id: host.id,
  title,
  status: "live",
  is_public: true,
  participant_count: participantCount,
  started_at: minutesAgo(startedMinutesAgo),
  ended_at: null,
  created_at: minutesAgo(startedMinutesAgo),
  updated_at: minutesAgo(1),
  host_name: host.name,
  host_username: host.handle,
  host_avatar_path: host.avatar,
});

export const screenshotSpaces: VoiceSpaceWithHost[] = [
  space("shot-space-1", people.sofia, "Book club: Thinking, Fast and Slow", 48, 25),
  space("shot-space-2", people.james, "Stoicism and modern life", 31, 50),
  space("shot-space-3", people.priya, "How do you build a reading habit?", 22, 12),
  space("shot-space-4", people.ethan, "Late night ideas: ask me anything", 17, 8),
];
