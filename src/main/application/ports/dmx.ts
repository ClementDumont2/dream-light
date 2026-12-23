import { DmxPort } from "../../../shared/api";

export default interface Dmx {
  listPorts(): Promise<DmxPort[]>;
  start(port: string): Promise<void>;
  update(channels: Record<number, number>): void;
  stop(): Promise<void>;
  isRunning(): boolean;
  getChannels(): number[];
}
