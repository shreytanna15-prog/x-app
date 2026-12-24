import { Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';

type SegmentedControlProps = {
  items: string[];
  selected: string;
  onChange: (value: string) => void;
};

export function SegmentedControl({ items, selected, onChange }: SegmentedControlProps) {
  return (
    <View style={styles.container}>
      {items.map((item) => {
        const active = item === selected;

        return (
          <Pressable
            key={item}
            onPress={() => onChange(item)}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}>
            <Text style={[styles.label, active && styles.labelActive]}>{item}</Text>
            <View style={[styles.indicator, active && styles.indicatorActive]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  item: {
    flex: 1,
    paddingTop: 8,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  itemPressed: {
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  label: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  labelActive: {
    color: theme.colors.text,
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    width: 48,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  indicatorActive: {
    backgroundColor: theme.colors.accent,
  },
});
