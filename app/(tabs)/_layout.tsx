import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HapticTab } from '@/components/haptic-tab';
import { getTabBarStyle, tabBarBaseOptions, tabIconMap } from '@/navigation/tab-options';

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      initialRouteName="index"
      screenOptions={({ route }) => {
        const icons = tabIconMap[route.name as keyof typeof tabIconMap] ?? tabIconMap.index;

        return {
          ...tabBarBaseOptions,
          tabBarButton: HapticTab,
          tabBarStyle: getTabBarStyle(bottom),
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons name={focused ? icons.active : icons.inactive} size={size ?? 22} color={color} />
          ),
        };
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
        }}
      />
      <Tabs.Screen
        name="spaces"
        options={{
          title: 'Spaces',
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
        }}
      />
    </Tabs>
  );
}
