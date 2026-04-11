# Farming Enterprise Management App - Agent Context

## Project Overview
This repository contains a React Native mobile application built with [Expo](https://expo.dev) and `expo-router` for file-based routing. It is a comprehensive "Farming Enterprise Management" system designed to track and manage various agricultural operations.

## Key Technologies & Dependencies
- **Framework:** React Native (v0.81) & Expo (v54+)
- **Routing:** `expo-router` (File-based routing)
- **Backend/Database:** Supabase (`@supabase/supabase-js`)
- **UI & Navigation:** `@react-navigation/native`, `@react-navigation/bottom-tabs`, `expo-blur`, `expo-symbols`, `react-native-reanimated`
- **Language:** TypeScript

## Directory Structure & Features
The application logic and screens are primarily located in the `app/` directory. Notable screens and modules include:
- `index.tsx` - Main dashboard/entry point
- `login.tsx` - Authentication screen
- **Farming Operations:** `crops.tsx`, `livestock.tsx`, `poultry.tsx`
- **Business Operations:** `finance.tsx`, `inventory.tsx`, `sales.tsx`, `reports.tsx`
- **System & Utility:** `ai-scanner.tsx`, `alerts.tsx`, `workflows.tsx`, `settings.tsx`

## General Guidelines for Agents
1. **Routing:** Because `expo-router` is used, creating a new file in the `app/` directory automatically exposes it as a new route.
2. **Backend Interaction:** Use the existing Supabase client setup for data fetching, insertion, and authentication.
3. **Styling and UI:** Follow the current codebase's styling conventions. (Note: The `name` in `package.json` mentions NativeWind, but always verify how styles are implemented in existing files before adding new ones).
4. **Code Standards:** Maintain TypeScript best practices. The project uses standard Expo ESLint configuration.
