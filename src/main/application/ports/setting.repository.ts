export type SettingKey = "dmx-port";

export default interface SettingRepository {
  find(key: SettingKey): string | undefined;
  save(key: SettingKey, value: string): void;
}
