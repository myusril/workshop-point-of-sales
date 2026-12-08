// React Native Testing Library registers its Jest matchers on import.
import "@testing-library/react-native";

// Reanimated's published mock loads the native worklets binding, which is not
// available in Jest. These are the animation/component APIs used by the vendored
// gluestack AlertDialog and Toast source.
const mockAnimationBuilder = {
  duration: () => mockAnimationBuilder,
  delay: () => mockAnimationBuilder,
  easing: () => mockAnimationBuilder,
  withInitialValues: () => mockAnimationBuilder,
};

jest.mock("react-native-reanimated", () => {
  const { View } = jest.requireActual("react-native") as {
    View: React.ComponentType<Record<string, unknown>>;
  };
  const Animated = {
    View,
    createAnimatedComponent: (component: unknown) => component,
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    Easing: { linear: () => 0 },
    FadeIn: mockAnimationBuilder,
    FadeOut: mockAnimationBuilder,
    SlideInUp: mockAnimationBuilder,
    ZoomIn: mockAnimationBuilder,
  };
});
