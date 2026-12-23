import Animation, { AnimationInput } from "../../../shared/types/animations";

export default interface AnimationRepository {
  findAll(): Animation[];
  findById(id: string): Animation | undefined;

  create(animation: AnimationInput): Animation;
  update(animation: Animation): void;
  delete(animationId: string): void;
}
