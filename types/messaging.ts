export type AuthProfile = {
  id: string;
  full_name: string;
  username: string;
  phone_number: string | null;
  phone_last4: string | null;
  avatar_path: string | null;
  bio: string | null;
  onboarded_at?: string | null;
  terms_accepted_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type ThreadKind = 'mutual_follow' | 'contact';

export type InboxThread = {
  thread_id: string;
  thread_kind: ThreadKind;
  last_message_preview: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  last_message_delivered_at?: string | null;
  peer_last_read_at?: string | null;
  unread_count: number;
  peer_id: string;
  /** App profile display name — never replaced by phonebook labels. */
  peer_name: string;
  peer_username: string;
  peer_avatar_path: string | null;
  /** Phonebook display name when this peer is a contact match (UI-only). */
  contact_label?: string | null;
  is_contact: boolean;
  is_mutual_follow: boolean;
  followed_by: boolean;
  is_favourite: boolean;
};

export type ContactMatch = {
  profile_id: string;
  full_name: string;
  username: string;
  avatar_path: string | null;
  contact_name: string;
  phone_last4: string;
  existing_thread_id: string | null;
  is_mutual_follow: boolean;
};

export type DirectoryPerson = {
  profile_id: string;
  full_name: string;
  username: string;
  avatar_path: string | null;
  is_following: boolean;
  followed_by: boolean;
  is_mutual_follow: boolean;
  is_contact: boolean;
  existing_thread_id: string | null;
};

export type MessageDeliveryStatus = "sent" | "delivered" | "read";

export type ThreadDetail = {
  thread_id: string;
  thread_kind: ThreadKind;
  peer_id: string;
  peer_name: string;
  peer_username: string;
  peer_avatar_path: string | null;
  is_contact: boolean;
  is_mutual_follow: boolean;
  can_message: boolean;
  peer_last_read_at: string | null;
  peer_last_seen_at: string | null;
};

export type ChatMessageRecord = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string | null;
  media_path: string | null;
  media_bucket: string | null;
  media_mime_type: string | null;
  created_at: string;
  delivered_at: string | null;
  reply_to_message_id: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  media_url?: string | null;
};

export type SyncedContactPayload = {
  display_name: string;
  phone_hash: string;
  phone_last4: string;
};

export type SignUpPayload = {
  email: string;
  password: string;
};

export type OnboardingInput = {
  fullName: string;
  username: string;
};

export type ProfileUpdateInput = {
  fullName: string;
  username: string;
  bio: string | null;
};
