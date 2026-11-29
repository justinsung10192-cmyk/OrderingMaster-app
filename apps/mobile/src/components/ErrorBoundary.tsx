import { Component, type ErrorInfo, type ReactNode } from 'react';
import { View, Text, Pressable } from 'react-native';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * 全域與分頁錯誤邊界防護。
 * 對應 ARCHITECTURE.md：ErrorBoundary。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private reset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <View className="flex-1 items-center justify-center bg-white p-6">
          <Text className="text-lg font-bold text-red-600">發生錯誤</Text>
          <Text className="mt-2 text-center text-gray-600">{this.state.error?.message ?? '未知錯誤'}</Text>
          <Pressable className="mt-4 rounded-lg bg-blue-600 px-6 py-3" onPress={this.reset}>
            <Text className="font-medium text-white">重試</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}
