import { Tabs } from 'expo-router';

export default function PlatformAdminLayout(): React.ReactElement {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#7c3aed' }}>
      <Tabs.Screen name="schools" options={{ title: '學校' }} />
      <Tabs.Screen name="tenants" options={{ title: '成員' }} />
    </Tabs>
  );
}
