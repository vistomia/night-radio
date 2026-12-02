import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { DarkTheme, NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import useAuth from "../hooks/useAuth";
import { CatalogScreen } from "../screens/CatalogScreen";
import { DjPanelScreen } from "../screens/DjPanelScreen";
import { ListenerScreen } from "../screens/ListenerScreen";
import { LoginScreen } from "../screens/LoginScreen";
import { PlaylistsScreen } from "../screens/PlaylistsScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import colors from "../theme/colors";

const Tab = createBottomTabNavigator();

const TAB_ICONS = {
  ENTRAR: { active: "log-in", inactive: "log-in-outline" },
  OUVINTE: { active: "radio", inactive: "radio-outline" },
  PLAYLISTS: { active: "albums", inactive: "albums-outline" },
  "DJ PANEL": { active: "options", inactive: "options-outline" },
  ACERVO: { active: "musical-notes", inactive: "musical-notes-outline" },
  CONTA: { active: "person", inactive: "person-outline" },
};

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.card,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.accent,
  },
};

function FigmaTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.tabBarContainer,
        { paddingBottom: Math.max(insets.bottom, 6) },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = options.tabBarLabel ?? options.title ?? route.name;
        const isFocused = state.index === index;
        const iconSpec = TAB_ICONS[route.name] || {
          active: "ellipse",
          inactive: "ellipse-outline",
        };

        const onPress = () => {
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        const onLongPress = () => {
          navigation.emit({
            type: "tabLongPress",
            target: route.key,
          });
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            onPress={onPress}
            onLongPress={onLongPress}
            style={[styles.tabItem, isFocused && styles.tabItemActive]}
          >
            <Ionicons
              name={isFocused ? iconSpec.active : iconSpec.inactive}
              size={16}
              color={isFocused ? colors.primary : "#52525B"}
            />
            <Text
              style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AppNavigator() {
  const { isAuthenticated, canAccessDjPanel } = useAuth();

  const navigatorKey = isAuthenticated
    ? canAccessDjPanel
      ? "staff"
      : "listener"
    : "guest";

  const initialRouteName = isAuthenticated
    ? canAccessDjPanel
      ? "DJ PANEL"
      : "OUVINTE"
    : "ENTRAR";

  return (
    <NavigationContainer theme={navigationTheme}>
      <Tab.Navigator
        key={navigatorKey}
        initialRouteName={initialRouteName}
        tabBar={(props) => <FigmaTabBar {...props} />}
        screenOptions={{
          headerShown: false,
        }}
      >
        {!isAuthenticated ? (
          <Tab.Screen name="ENTRAR" component={LoginScreen} />
        ) : null}

        <Tab.Screen name="OUVINTE" component={ListenerScreen} />
        <Tab.Screen name="PLAYLISTS" component={PlaylistsScreen} />

        {isAuthenticated && canAccessDjPanel ? (
          <>
            <Tab.Screen name="DJ PANEL" component={DjPanelScreen} />
            <Tab.Screen name="ACERVO" component={CatalogScreen} />
          </>
        ) : null}

        {isAuthenticated ? (
          <Tab.Screen name="CONTA" component={ProfileScreen} />
        ) : null}
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: "#18181B",
    paddingTop: 6,
    paddingHorizontal: 6,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 2,
  },
  tabItemActive: {
    backgroundColor: colors.card,
  },
  tabLabel: {
    color: "#52525B",
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  tabLabelActive: {
    color: colors.primary,
  },
});

export default AppNavigator;
