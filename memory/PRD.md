# Gameboxd - Product Requirements Document

## Overview
Gameboxd is a social gaming platform (like Letterboxd for games) where players discover, review, and curate games. Built with React Native (Expo) frontend and FastAPI backend with MongoDB.

## Architecture
- **Frontend**: React Native Expo (SDK 54), file-based routing with expo-router
- **Backend**: FastAPI (Python) with MongoDB (motor async driver)
- **Database**: MongoDB
- **Auth**: Simple email/password with bcrypt hashing (user_id context-based)

## Features Implemented

### 1. Home Screen
- Hero card with trending game (full-width cover image)
- Netflix-style horizontal scrolling rows: "Popular This Week", "New Releases", "Continue Exploring"
- Game cards with cover art, title, and rating
- Pull-to-refresh support
- Login button for unauthenticated users

### 2. Reviews Tab
- Review feed showing all community reviews
- Each review card: game cover, game title, star rating, review text, username, likes count
- Filter by: Recent, Popular
- Like/unlike reviews (authenticated)
- Empty state with call-to-action

### 3. Lists Tab
- Browse community-created game lists
- List cards with stacked game cover thumbnails
- Shows title, game count, creator, description
- Empty state with call-to-action

### 4. Profile Tab
- Unauthenticated: Sign in prompt with CTA button
- Authenticated: Avatar, username, bio
- Stats: Games, Reviews, Followers, Following
- Game Library with shelf tabs: Played, Playing, Want to Play, Dropped
- Game grid showing covers in selected shelf

### 5. Game Detail Screen (Modal)
- Full cover image with overlay gradient
- Title, developer, release year
- Star rating with count
- Genre tags
- Description
- Status badge if game is in library
- Action buttons: Start Playing, Wishlist, Played

### 6. FAB (+) Action Modal
- Bottom sheet with 3 actions:
  - Log a Game: Select game → Choose status → Rate → Submit
  - Write a Review: Select game → Rate → Write text → Publish
  - Create a List: Title → Description → Select games → Create
- Game picker with search functionality

### 7. Auth Flow (Modal)
- Login / Register toggle
- Username (register only), email, password fields
- Context-based auth (no JWT tokens)
- Error handling for duplicates and invalid credentials

## API Endpoints
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login
- `GET /api/games` - List games (with search, genre filter, pagination)
- `GET /api/games/{id}` - Get game details
- `POST /api/games/seed` - Seed mock game data
- `POST /api/logs` - Create/update game log
- `GET /api/logs/user/{user_id}` - Get user's game logs
- `POST /api/reviews` - Create review
- `GET /api/reviews` - Get reviews (with filters, sorting)
- `POST /api/reviews/{id}/like` - Like/unlike review
- `POST /api/lists` - Create game list
- `GET /api/lists` - Get public lists
- `GET /api/lists/{id}` - Get list details
- `PUT /api/lists/{id}` - Update list
- `POST /api/follow` - Follow user
- `DELETE /api/follow/{id}` - Unfollow user
- `GET /api/followers/{user_id}` - Get followers
- `GET /api/following/{user_id}` - Get following
- `GET /api/activity/feed` - Get activity feed
- `GET /api/activity/global` - Get global activity
- `GET /api/profile/{user_id}` - Get user profile with stats
- `PUT /api/profile/{user_id}` - Update profile
- `GET /api/users/search` - Search users

## Design System
- **Theme**: Dark cinematic with blue-purple accent
- **Primary Brand**: #4829B2
- **Primary Brand Light**: #6B4BDB
- **Background**: #05050A
- **Surface 1**: #0D0D16
- **Surface 2**: #161622
- **Text Primary**: #F0F0F8
- **Text Secondary**: #8A8A9D
- **Star Gold**: #FFD700
- **Border**: #1C1C28

## Game Data
- 6 mock games with AI-generated cover images stored as URLs
- Titles: Ethereal Blades, Neon Shadows, Cozy Corner Cafe, Dark Souls: Reborn, Neon Drift, Shadows of Blackwood Manor
