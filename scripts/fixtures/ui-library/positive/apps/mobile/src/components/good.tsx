import type { ViewProps } from "react-native";
import { FlatList, SafeAreaView, ScrollView } from "react-native";

export const Good = (_props: ViewProps) => (
  <SafeAreaView>
    <ScrollView>
      <FlatList data={[]} renderItem={() => null} />
    </ScrollView>
  </SafeAreaView>
);
