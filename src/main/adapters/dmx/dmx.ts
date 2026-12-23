import { SerialPort } from "serialport";
import Dmx from "../../application/ports/dmx";
import { wait } from "../../utils/time";
import { DMX_CHANNELS } from "../../../shared/dmx";
import { DmxPort } from "../../../shared/api";

export default class DmxUniverse implements Dmx {
  private port: SerialPort | undefined;
  private frame = Buffer.alloc(DMX_CHANNELS + 1); // [0] = start code, [1..512] = channels
  private running = false;

  /** USB adapters first: Linux also lists dozens of motherboard ports (/dev/ttyS*). */
  async listPorts(): Promise<DmxPort[]> {
    const ports = await SerialPort.list();
    return ports
      .sort((a, b) => Number(!!b.vendorId) - Number(!!a.vendorId))
      .map(({ path, manufacturer }) => ({
        path,
        label: manufacturer ? `${path} (${manufacturer})` : path,
      }));
  }

  async start(path: string): Promise<void> {
    const port = new SerialPort({
      path,
      baudRate: 250000,
      dataBits: 8,
      stopBits: 2,
      parity: "none",
      autoOpen: false,
    });
    this.port = port;
    await new Promise<void>((res, rej) =>
      port.open((e) => {
        return e ? rej(e) : res();
      }),
    );
    await new Promise<void>((res) => port.drain(() => res()));
    this.running = true;
    this.loop(port);
  }

  // channels are 1-based: update({ 1: 128, 6: 255 })
  update(channels: Record<number, number>): void {
    //logger: log dmx entries
    //console.log(`record dmx ${JSON.stringify(channels)}`);
    for (const [c, v] of Object.entries(channels)) {
      const channel = Number(c);
      // Channel 0 is the start code: overwriting it makes every fixture ignore the frame.
      if (!Number.isInteger(channel) || channel < 1 || channel > DMX_CHANNELS)
        throw new Error(`DMX channel out of 1–${DMX_CHANNELS}: ${c}`);
      // The Buffer would wrap instead (256 → 0, 300 → 44) and truncate decimals.
      this.frame[channel] = Math.min(255, Math.max(0, Math.round(v)));
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  getChannels(): number[] {
    return [...this.frame.subarray(1)];
  }

  async stop(): Promise<void> {
    this.running = false;
    const port = this.port;
    if (port?.isOpen) await new Promise<void>((res) => port.close(() => res()));
  }

  private set(port: SerialPort, o: { brk: boolean }): Promise<void> {
    return new Promise((res, rej) => port.set(o, (e) => (e ? rej(e) : res())));
  }

  private async loop(port: SerialPort): Promise<void> {
    while (this.running) {
      try {
        await this.set(port, { brk: true });
        await wait(1); // break: spec min 88us
        await this.set(port, { brk: false });
        // Awaited: an error thrown from the callback would escape this try/catch and crash the main process.
        await new Promise<void>((res, rej) =>
          port.write(this.frame, (e) => (e ? rej(e) : res())),
        );
        await wait(50);
      } catch (e) {
        // After a change of port, the previous loop ends here, on its closed port: it must not stop the new one.
        if (this.port !== port) return;
        console.error("DMX loop stopped:", e);
        this.running = false;
      }
    }
  }
}
