import { AppMessage, StateName } from "../../../shared/messages";

export default abstract class State {
  // Abstract so a new state cannot forget it: forceState and startStateMachine look states up by it.
  abstract readonly type: StateName;
  public abstract onEnter(): void;
  public abstract onExit(): void;
  public abstract onMessage(message: AppMessage): void;
}
