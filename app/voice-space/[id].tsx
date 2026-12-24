import { useLocalSearchParams } from 'expo-router';
import VoiceSpaceScreen from '@/screens/voice-space-screen';

export default function VoiceSpaceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <VoiceSpaceScreen spaceId={id} />;
}
