import React from "react";
import {
  createNavigationContainerRef,
  NavigationContainer,
} from "@react-navigation/native";
import Router from "./router";

export const navigationRef = createNavigationContainerRef<any>();

export function navigateToTab(routeName: string) {
  if (navigationRef.isReady()) {
    navigationRef.navigate(routeName);
  }
}

export default function Navigation() {
  return (
    <NavigationContainer ref={navigationRef}>
      <Router />
    </NavigationContainer>
  );
}
