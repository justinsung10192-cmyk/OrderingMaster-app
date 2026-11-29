import { Tabs } from 'expo-router';

export default function UserLayout(): React.ReactElement {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#2563eb' }}>
      <Tabs.Screen name="index" options={{ title: '訂餐' }} />
      <Tabs.Screen name="wallet" options={{ title: '錢包' }} />
      <Tabs.Screen name="vote" options={{ title: '投票' }} />
      <Tabs.Screen name="calendar" options={{ title: '行事曆' }} />
      <Tabs.Screen name="settings" options={{ title: '設定' }} />
    </Tabs>
  );
}
