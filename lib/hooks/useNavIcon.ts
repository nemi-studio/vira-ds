export function useNavIcon(iconName: string, isActive: boolean): string {
  void iconName;
  return isActive ? "'FILL' 1, 'wght' 400" : "'FILL' 0, 'wght' 400";
}
