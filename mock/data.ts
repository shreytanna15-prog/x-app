import type { Post } from '@/types/posts';

export type User = {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  bio?: string;
  verified?: boolean;
};

export type Comment = {
  id: string;
  userId: string;
  timestamp: string;
  content: string;
  likes: number;
  children?: Comment[];
};

export type Conversation = {
  id: string;
  userId: string;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  online?: boolean;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  text: string;
  timestamp: string;
  status?: 'sent' | 'delivered' | 'read';
};

export type Profile = {
  userId: string;
  coverImage: string;
  bio: string;
  location: string;
  website: string;
  joined: string;
  following: number;
  followers: number;
};

export const currentUserId = 'u1';

export const users: User[] = [
  {
    id: 'u1',
    name: 'Rajat',
    handle: '@Rajat6753164603',
    avatar: '',
    bio: 'Building a black X-style social UI.',
    verified: false,
  },
  {
    id: 'u2',
    name: 'Mila Chen',
    handle: '@milachen',
    avatar: 'https://i.pravatar.cc/160?img=32',
    verified: true,
  },
  {
    id: 'u3',
    name: 'Jordan Lee',
    handle: '@jordanlee',
    avatar: 'https://i.pravatar.cc/160?img=48',
  },
  {
    id: 'u4',
    name: 'Nina Patel',
    handle: '@ninapatel',
    avatar: 'https://i.pravatar.cc/160?img=44',
    verified: true,
  },
  {
    id: 'u5',
    name: 'Theo Rivera',
    handle: '@theor',
    avatar: 'https://i.pravatar.cc/160?img=22',
  },
  {
    id: 'u6',
    name: 'Sora Kim',
    handle: '@sorakim',
    avatar: 'https://i.pravatar.cc/160?img=5',
  },
];

export const usersById = Object.fromEntries(users.map((user) => [user.id, user])) as Record<
  string,
  User
>;

export const feedPosts: Post[] = [
  {
    id: 'p1',
    userId: 'u2',
    timestamp: '2m',
    content:
      'A polished social product is 70% rhythm. The right spacing and motion make the whole thing feel trustworthy before anyone reads a word.',
    image:
      'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80',
    likes: 482,
    comments: 64,
    shares: 19,
    liked: true,
  },
  {
    id: 'p2',
    userId: 'u1',
    timestamp: '14m',
    content:
      'Late-night build update: the new composer feels lighter, calmer, and faster. Tiny details, huge difference.',
    likes: 238,
    comments: 18,
    shares: 11,
  },
  {
    id: 'p3',
    userId: 'u4',
    timestamp: '33m',
    content:
      'If your dark mode needs pure black everywhere, add one elevated layer that catches light. That contrast is where the premium feel lives.',
    image:
      'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1200&q=80',
    likes: 922,
    comments: 102,
    shares: 41,
  },
  {
    id: 'p4',
    userId: 'u3',
    timestamp: '1h',
    content:
      'Shipped a prototype for threaded replies today. No backend yet, still feels real when the interface respects hierarchy and pacing.',
    likes: 153,
    comments: 9,
    shares: 5,
  },
  {
    id: 'p5',
    userId: 'u1',
    timestamp: '2h',
    content:
      'Replying to @milachen: agree. A great feed is less about adding cards and more about removing visual hesitation.',
    likes: 119,
    comments: 14,
    shares: 4,
    replyTo: 'p1',
  },
  {
    id: 'p6',
    userId: 'u6',
    timestamp: '4h',
    content:
      'Moodboard for the next release. Cold metal, glass reflections, and one electric blue accent.',
    image:
      'https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1200&q=80',
    likes: 644,
    comments: 28,
    shares: 32,
  },
];

export const commentsByPostId: Record<string, Comment[]> = {
  p1: [
    {
      id: 'c1',
      userId: 'u1',
      timestamp: '1m',
      content: 'That first sentence is the whole playbook.',
      likes: 14,
      children: [
        {
          id: 'c1-1',
          userId: 'u2',
          timestamp: 'Just now',
          content: 'Exactly. Rhythm is interface memory.',
          likes: 6,
        },
      ],
    },
    {
      id: 'c2',
      userId: 'u5',
      timestamp: '3m',
      content: 'Spacing is the new branding. People feel it before they can name it.',
      likes: 21,
    },
    {
      id: 'c3',
      userId: 'u3',
      timestamp: '7m',
      content: 'Would love a thread on how you decide when to use soft separators vs full cards.',
      likes: 9,
    },
  ],
  p2: [
    {
      id: 'c4',
      userId: 'u4',
      timestamp: '4m',
      content: 'The new composer looks expensive in the best way.',
      likes: 18,
    },
  ],
  p3: [
    {
      id: 'c5',
      userId: 'u2',
      timestamp: '5m',
      content: 'One elevated plane changes everything.',
      likes: 12,
    },
  ],
};

export const conversations: Conversation[] = [
  {
    id: 'd1',
    userId: 'u2',
    lastMessage: 'Sent the revised mock. The chat bubbles feel perfect now.',
    timestamp: '1m',
    unreadCount: 2,
    online: true,
  },
  {
    id: 'd2',
    userId: 'u4',
    lastMessage: 'Tomorrow works. Let’s review the profile media grid then.',
    timestamp: '16m',
    unreadCount: 0,
  },
  {
    id: 'd3',
    userId: 'u3',
    lastMessage: 'Can you send that interaction spec when you get a minute?',
    timestamp: '42m',
    unreadCount: 1,
    online: true,
  },
  {
    id: 'd4',
    userId: 'u6',
    lastMessage: 'Love the new dark palette. It feels calmer.',
    timestamp: '2h',
    unreadCount: 0,
  },
];

export const messagesByConversationId: Record<string, ChatMessage[]> = {
  d1: [
    {
      id: 'm1',
      senderId: 'u2',
      text: 'How are you feeling about the home feed direction?',
      timestamp: '10:12',
    },
    {
      id: 'm2',
      senderId: currentUserId,
      text: 'Pretty good. The hierarchy finally feels effortless.',
      timestamp: '10:14',
      status: 'read',
    },
    {
      id: 'm3',
      senderId: 'u2',
      text: 'Sent the revised mock. The chat bubbles feel perfect now.',
      timestamp: '10:18',
    },
  ],
  d2: [
    {
      id: 'm4',
      senderId: currentUserId,
      text: 'That profile header is close. I just want a little more contrast.',
      timestamp: '09:10',
      status: 'read',
    },
    {
      id: 'm5',
      senderId: 'u4',
      text: 'Tomorrow works. Let’s review the profile media grid then.',
      timestamp: '09:16',
    },
  ],
  d3: [
    {
      id: 'm6',
      senderId: 'u3',
      text: 'Can you send that interaction spec when you get a minute?',
      timestamp: '08:44',
    },
  ],
  d4: [
    {
      id: 'm7',
      senderId: 'u6',
      text: 'Love the new dark palette. It feels calmer.',
      timestamp: 'Yesterday',
    },
    {
      id: 'm8',
      senderId: currentUserId,
      text: 'That was the goal. Quiet confidence.',
      timestamp: 'Yesterday',
      status: 'delivered',
    },
  ],
};

export const profile: Profile = {
  userId: currentUserId,
  coverImage:
    'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1400&q=80',
  bio: 'Designing interfaces that feel alive, calm, and a little cinematic.',
  location: 'San Francisco, CA',
  website: 'erudite.app',
  joined: 'Joined June 2021',
  following: 3,
  followers: 0,
};

export const profilePosts = feedPosts.filter((post) => post.userId === currentUserId);

export const profileReplies = feedPosts.filter(
  (post) => post.userId === currentUserId && Boolean(post.replyTo)
);

export const profileMedia = feedPosts
  .filter((post) => post.userId === currentUserId && post.image)
  .map((post) => ({
    id: post.id,
    image: post.image as string,
    caption: post.content,
  }));

export const composerPreviewImages = [
  profile.coverImage,
  ...feedPosts.filter((post) => post.image).map((post) => post.image as string),
];

export function getPostById(id: string) {
  return feedPosts.find((post) => post.id === id);
}

export function getConversationById(id: string) {
  return conversations.find((conversation) => conversation.id === id);
}


