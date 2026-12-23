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
    await this.dmx.stop();
    await this.dmx.start(port);
    // After start: a port that does not open must not replace the one that works on the next launch.
    this.settingRepository.save("dmx-port", port);
  }

  // The user's choice wins over DMX_DEFAULT_PORT, otherwise it would be lost on every restart.
  private currentPort(): string | undefined {
    return this.settingRepository.find("dmx-port") ?? this.defaultPort;
  }
}
