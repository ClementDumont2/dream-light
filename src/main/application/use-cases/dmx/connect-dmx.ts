import { DmxSettings } from "../../../../shared/api";
import Dmx from "../../ports/dmx";
import SettingRepository from "../../ports/setting.repository";

export default class ConnectDmx {
  private readonly dmx: Dmx;
  private readonly settingRepository: SettingRepository;
  private readonly defaultPort: string | undefined;

  constructor(
    dmx: Dmx,
    settingRepository: SettingRepository,
    defaultPort: string | undefined,
  ) {
    this.dmx = dmx;
    this.settingRepository = settingRepository;
    this.defaultPort = defaultPort;
  }

  async getSettings(): Promise<DmxSettings> {
    return { port: this.currentPort(), ports: await this.dmx.listPorts() };
  }

  /** On startup. A fresh install has no port yet: it is chosen in the settings screen. */
  async connectToCurrentPort(): Promise<void> {
    const port = this.currentPort();
    if (port) await this.dmx.start(port);
  }

  async connect(port: string): Promise<void> {
    // The path comes from the renderer: only a real serial port may be opened, not any file.
    const ports = await this.dmx.listPorts();
    if (!ports.some((p) => p.path === port))
      throw new Error(`Interface introuvable : ${port}`);
    const previous = this.dmx.isRunning() ? this.currentPort() : undefined;
    await this.dmx.stop();
    try {
      await this.dmx.start(port);
    } catch (e) {
      // A wrong choice in the settings must not black out a running show.
      // If the previous port is gone too, the user still needs the error about the one they chose.
      if (previous) await this.dmx.start(previous).catch(console.error);
      throw e;
    }
    // After start: a port that does not open must not replace the one that works on the next launch.
    this.settingRepository.save("dmx-port", port);
  }

  // The user's choice wins over DMX_DEFAULT_PORT, otherwise it would be lost on every restart.
  private currentPort(): string | undefined {
    return this.settingRepository.find("dmx-port") ?? this.defaultPort;
  }
}
