import {
  AppMessage,
  AppMessageType,
  StateName,
} from "../../../shared/messages";
import State from "./state";

export class StateMachine {
  states: State[];
  currentState: State | null = null;

  constructor(states: State[]) {
    this.states = states;
  }

  async startStateMachine(): Promise<void> {
    const homeState = this.states.find((s) => s.type === "home-state");
    if (!homeState) {
      throw new Error("Unable to start state machine");
    }
    this.currentState = homeState;
    this.currentState.onEnter();
  }

  forceState(state: StateName): void {
    if (!this.currentState) return;
    const newState = this.states.find((s) => s.type === state);
    if (!newState || newState === this.currentState) return;
    this.currentState.onExit();
    this.currentState = newState;
    this.currentState.onEnter();
  }

  // force-state is about which state runs, so no state handles it: the machine does.
  handleMessage(message: AppMessage): void {
    if (message.type === AppMessageType.ForceState)
      return this.forceState(message.data);
    this.currentState?.onMessage(message);
  }
}
