export type PostAuthor = {
  id: string;
  name: string;
  handle: string;
  avatar: string | null;
  verified?: boolean;
};

export type PostCommentAuthor = {
  id: string;
  name: string;
  handle: string;
  avatar: string | null;
};

export type Post = {
  id: string;
  userId: string;
  timestamp: string;
  content: string;
  image?: string;
  likes: number;
  comments: number;
  shares: number;
  liked?: boolean;
  reposted?: boolean;
  repostCount?: number;
  hated?: boolean;
  hateCount?: number;
  replyTo?: string | null;
  createdAt?: string;
  author?: PostAuthor;
};

export type PostComment = {
  id: string;
  postId: string;
  userId: string;
  parentCommentId?: string | null;
  timestamp: string;
  content: string;
  likes: number;
  createdAt?: string;
  author?: PostCommentAuthor;
  children?: PostComment[];
};
