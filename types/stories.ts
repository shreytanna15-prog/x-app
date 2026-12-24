export type Story = {
  id: string;
  user_id: string;
  image_path: string;
  image_bucket: string;
  expires_at: string;
  created_at: string;
  profiles?: {
    full_name: string;
    avatar_path: string | null;
  };
  image_url?: string;
};
