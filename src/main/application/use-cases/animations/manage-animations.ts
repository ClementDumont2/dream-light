import Animation, { AnimationInput } from "../../../../shared/types/animations";
import AnimationRepository from "../../ports/animation.repository";

export default class ManageAnimations {
  private animationRepository: AnimationRepository;

  constructor(animationRepository: AnimationRepository) {
    this.animationRepository = animationRepository;
  }

  list(): Animation[] {
    return this.animationRepository.findAll();
  }

  getById(id: string): Animation {
    const animation = this.animationRepository.findById(id);
    if (!animation) throw new Error(`Animation not found: ${id}`);
    return animation;
  }

  create(animation: AnimationInput): Animation {
    return this.animationRepository.create(animation);
  }

  update(animation: Animation): void {
    this.animationRepository.update(animation);
  }

  delete(animationId: string): void {
    this.animationRepository.delete(animationId);
  }
}
