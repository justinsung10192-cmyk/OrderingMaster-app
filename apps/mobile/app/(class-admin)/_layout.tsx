import { Tabs } from 'expo-router';

export default function ClassAdminLayout(): React.ReactElement {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#ea580c' }}>
      <Tabs.Screen name="dashboard" options={{ title: '總覽' }} />
      <Tabs.Screen name="verify" options={{ title: '核銷' }} />
      <Tabs.Screen name="schedule" options={{ title: '排程' }} />
      <Tabs.Screen name="menu" options={{ title: '菜單' }} />
      <Tabs.Screen name="governance" options={{ title: '治理' }} />
      <Tabs.Screen name="my-order" options={{ title: '我的訂餐' }} />
    </Tabs>
  );
}
