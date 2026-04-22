#!/usr/bin/env python3
"""
Comprehensive Backend API Test Suite for Gameboxd
Tests all endpoints in priority order as specified in the review request.
"""

import requests
import json
import sys
from typing import Dict, Any, Optional

# Backend URL from environment
BACKEND_URL = "https://review-central-21.preview.emergentagent.com/api"

class GameboxdAPITester:
    def __init__(self):
        self.base_url = BACKEND_URL
        self.test_users = {}
        self.test_games = []
        self.test_logs = []
        self.test_reviews = []
        self.test_lists = []
        self.test_follows = []
        self.session = requests.Session()
        
    def log(self, message: str, level: str = "INFO"):
        """Log test messages"""
        print(f"[{level}] {message}")
        
    def make_request(self, method: str, endpoint: str, data: Optional[Dict] = None, params: Optional[Dict] = None) -> Dict[str, Any]:
        """Make HTTP request and return response"""
        url = f"{self.base_url}{endpoint}"
        
        try:
            if method.upper() == "GET":
                response = self.session.get(url, params=params)
            elif method.upper() == "POST":
                response = self.session.post(url, json=data, params=params)
            elif method.upper() == "PUT":
                response = self.session.put(url, json=data, params=params)
            elif method.upper() == "DELETE":
                response = self.session.delete(url, params=params)
            else:
                raise ValueError(f"Unsupported method: {method}")
            
            # Handle response
            try:
                response_data = response.json() if response.content else {}
            except json.JSONDecodeError:
                response_data = {"error": "Invalid JSON response", "text": response.text}
                
            return {
                "status_code": response.status_code,
                "data": response_data,
                "success": 200 <= response.status_code < 300
            }
        except requests.exceptions.RequestException as e:
            return {
                "status_code": 0,
                "data": {"error": str(e)},
                "success": False
            }
    
    def test_auth_endpoints(self) -> bool:
        """Test authentication endpoints - HIGH PRIORITY"""
        self.log("=== Testing Auth Endpoints ===")
        
        # Test user registration
        self.log("Testing user registration...")
        
        # Try to register test user 1 (might already exist)
        user1_data = {
            "username": "testuser1",
            "email": "test@gameboxd.com",
            "password": "test123"
        }
        
        response = self.make_request("POST", "/auth/register", user1_data)
        if response["status_code"] == 400 and "already registered" in response["data"].get("detail", ""):
            # User already exists, try to login instead
            self.log("User 1 already exists, testing login...")
            login_response = self.make_request("POST", "/auth/login", {
                "email": user1_data["email"],
                "password": user1_data["password"]
            })
            if login_response["success"]:
                self.test_users["user1"] = {
                    "id": login_response["data"]["user_id"],
                    "email": user1_data["email"],
                    "password": user1_data["password"],
                    "username": login_response["data"]["username"]
                }
                self.log(f"✅ User 1 login successful: {self.test_users['user1']['id']}")
            else:
                self.log(f"❌ User 1 login failed: {login_response['data']}", "ERROR")
                return False
        elif response["success"]:
            self.test_users["user1"] = {
                "id": response["data"]["user_id"],
                "email": user1_data["email"],
                "password": user1_data["password"],
                "username": user1_data["username"]
            }
            self.log(f"✅ User 1 registered successfully: {self.test_users['user1']['id']}")
        else:
            self.log(f"❌ User 1 registration failed: {response['data']}", "ERROR")
            return False
        
        # Try to register test user 2 (might already exist)
        user2_data = {
            "username": "testuser2",
            "email": "user2@gameboxd.com",
            "password": "test123"
        }
        
        response = self.make_request("POST", "/auth/register", user2_data)
        if response["status_code"] == 400 and "already registered" in response["data"].get("detail", ""):
            # User already exists, try to login instead
            self.log("User 2 already exists, testing login...")
            login_response = self.make_request("POST", "/auth/login", {
                "email": user2_data["email"],
                "password": user2_data["password"]
            })
            if login_response["success"]:
                self.test_users["user2"] = {
                    "id": login_response["data"]["user_id"],
                    "email": user2_data["email"],
                    "password": user2_data["password"],
                    "username": login_response["data"]["username"]
                }
                self.log(f"✅ User 2 login successful: {self.test_users['user2']['id']}")
            else:
                self.log(f"❌ User 2 login failed: {login_response['data']}", "ERROR")
                return False
        elif response["success"]:
            self.test_users["user2"] = {
                "id": response["data"]["user_id"],
                "email": user2_data["email"],
                "password": user2_data["password"],
                "username": user2_data["username"]
            }
            self.log(f"✅ User 2 registered successfully: {self.test_users['user2']['id']}")
        else:
            self.log(f"❌ User 2 registration failed: {response['data']}", "ERROR")
            return False
        
        # Test duplicate email registration with a new email
        self.log("Testing duplicate email registration...")
        response = self.make_request("POST", "/auth/register", user1_data)
        if response["status_code"] != 400:
            self.log(f"❌ Duplicate email should return 400, got {response['status_code']}", "ERROR")
            return False
        self.log("✅ Duplicate email registration properly rejected")
        
        # Test login with valid credentials
        self.log("Testing login with valid credentials...")
        login_data = {
            "email": user1_data["email"],
            "password": user1_data["password"]
        }
        
        response = self.make_request("POST", "/auth/login", login_data)
        if not response["success"]:
            self.log(f"❌ Login failed: {response['data']}", "ERROR")
            return False
        
        if response["data"]["user_id"] != self.test_users["user1"]["id"]:
            self.log(f"❌ Login returned wrong user_id", "ERROR")
            return False
        self.log("✅ Login successful with valid credentials")
        
        # Test login with invalid credentials
        self.log("Testing login with invalid credentials...")
        invalid_login = {
            "email": user1_data["email"],
            "password": "wrongpassword"
        }
        
        response = self.make_request("POST", "/auth/login", invalid_login)
        if response["status_code"] != 401:
            self.log(f"❌ Invalid login should return 401, got {response['status_code']}", "ERROR")
            return False
        self.log("✅ Invalid credentials properly rejected")
        
        return True
    
    def test_game_endpoints(self) -> bool:
        """Test game endpoints - HIGH PRIORITY"""
        self.log("=== Testing Game Endpoints ===")
        
        # Test game seeding
        self.log("Testing game seeding...")
        response = self.make_request("POST", "/games/seed")
        if not response["success"]:
            self.log(f"❌ Game seeding failed: {response['data']}", "ERROR")
            return False
        self.log(f"✅ Games seeded successfully: {response['data']['message']}")
        
        # Test get games
        self.log("Testing get games...")
        response = self.make_request("GET", "/games")
        if not response["success"]:
            self.log(f"❌ Get games failed: {response['data']}", "ERROR")
            return False
        
        games = response["data"]
        if not games or len(games) == 0:
            self.log("❌ No games returned", "ERROR")
            return False
        
        self.test_games = games
        self.log(f"✅ Retrieved {len(games)} games")
        
        # Test pagination
        self.log("Testing games pagination...")
        response = self.make_request("GET", "/games", params={"skip": 0, "limit": 2})
        if not response["success"] or len(response["data"]) != 2:
            self.log(f"❌ Pagination failed", "ERROR")
            return False
        self.log("✅ Games pagination working")
        
        # Test genre filtering
        self.log("Testing genre filtering...")
        response = self.make_request("GET", "/games", params={"genre": "Action"})
        if not response["success"]:
            self.log(f"❌ Genre filtering failed: {response['data']}", "ERROR")
            return False
        
        filtered_games = response["data"]
        for game in filtered_games:
            if "Action" not in game["genres"]:
                self.log(f"❌ Genre filter returned non-Action game: {game['title']}", "ERROR")
                return False
        self.log(f"✅ Genre filtering working, found {len(filtered_games)} Action games")
        
        # Test get game by ID
        if self.test_games:
            game_id = self.test_games[0]["id"]
            self.log(f"Testing get game by ID: {game_id}")
            response = self.make_request("GET", f"/games/{game_id}")
            if not response["success"]:
                self.log(f"❌ Get game by ID failed: {response['data']}", "ERROR")
                return False
            
            game = response["data"]
            if game["id"] != game_id:
                self.log(f"❌ Wrong game returned", "ERROR")
                return False
            self.log(f"✅ Get game by ID working: {game['title']}")
        
        # Test invalid game ID
        self.log("Testing invalid game ID...")
        response = self.make_request("GET", "/games/invalid_id")
        if response["status_code"] != 404:
            self.log(f"❌ Invalid game ID should return 404, got {response['status_code']}", "ERROR")
            return False
        self.log("✅ Invalid game ID properly handled")
        
        return True
    
    def test_game_log_endpoints(self) -> bool:
        """Test game log endpoints - MEDIUM PRIORITY"""
        self.log("=== Testing Game Log Endpoints ===")
        
        if not self.test_users or not self.test_games:
            self.log("❌ Need users and games for log testing", "ERROR")
            return False
        
        user_id = self.test_users["user1"]["id"]
        game_id = self.test_games[0]["id"]
        
        # Test creating game log
        self.log("Testing create game log...")
        log_data = {
            "game_id": game_id,
            "status": "playing",
            "rating": 4.5,
            "hours_played": 10
        }
        
        response = self.make_request("POST", "/logs", log_data, params={"user_id": user_id})
        if not response["success"]:
            # Check if it's a server error with HTML response
            if response["status_code"] == 500 or "Internal Server Error" in str(response["data"]):
                self.log(f"❌ Create game log failed with server error: {response['status_code']}", "ERROR")
                return False
            else:
                self.log(f"❌ Create game log failed: {response['data']}", "ERROR")
                return False
        
        log = response["data"]
        self.test_logs.append(log)
        self.log(f"✅ Game log created: {log['status']} for game {game_id}")
        
        # Test updating existing log
        self.log("Testing update existing log...")
        updated_log_data = {
            "game_id": game_id,
            "status": "played",
            "rating": 5.0,
            "hours_played": 25
        }
        
        response = self.make_request("POST", "/logs", updated_log_data, params={"user_id": user_id})
        if not response["success"]:
            self.log(f"❌ Update game log failed: {response['data']}", "ERROR")
            return False
        
        updated_log = response["data"]
        if updated_log["status"] != "played" or updated_log["rating"] != 5.0:
            self.log(f"❌ Log not properly updated", "ERROR")
            return False
        self.log("✅ Game log updated successfully")
        
        # Test different statuses
        statuses = ["want_to_play", "dropped"]
        for i, status in enumerate(statuses):
            if i + 1 < len(self.test_games):
                game_id = self.test_games[i + 1]["id"]
                log_data = {
                    "game_id": game_id,
                    "status": status,
                    "hours_played": 5 if status == "dropped" else 0
                }
                
                response = self.make_request("POST", "/logs", log_data, params={"user_id": user_id})
                if not response["success"]:
                    self.log(f"❌ Create log with status {status} failed", "ERROR")
                    return False
                self.test_logs.append(response["data"])
                self.log(f"✅ Created log with status: {status}")
        
        # Test get user logs
        self.log("Testing get user logs...")
        response = self.make_request("GET", f"/logs/user/{user_id}")
        if not response["success"]:
            self.log(f"❌ Get user logs failed: {response['data']}", "ERROR")
            return False
        
        user_logs = response["data"]
        if len(user_logs) == 0:
            self.log("❌ No user logs returned", "ERROR")
            return False
        self.log(f"✅ Retrieved {len(user_logs)} user logs")
        
        # Test status filter
        self.log("Testing status filter...")
        response = self.make_request("GET", f"/logs/user/{user_id}", params={"status": "played"})
        if not response["success"]:
            self.log(f"❌ Status filter failed: {response['data']}", "ERROR")
            return False
        
        played_logs = response["data"]
        for log in played_logs:
            if log["status"] != "played":
                self.log(f"❌ Status filter returned wrong status: {log['status']}", "ERROR")
                return False
        self.log(f"✅ Status filter working, found {len(played_logs)} played games")
        
        return True
    
    def test_review_endpoints(self) -> bool:
        """Test review endpoints - MEDIUM PRIORITY"""
        self.log("=== Testing Review Endpoints ===")
        
        if not self.test_users or not self.test_games:
            self.log("❌ Need users and games for review testing", "ERROR")
            return False
        
        user1_id = self.test_users["user1"]["id"]
        user2_id = self.test_users["user2"]["id"]
        game_id = self.test_games[0]["id"]
        
        # Test creating review
        self.log("Testing create review...")
        review_data = {
            "game_id": game_id,
            "rating": 4.5,
            "text": "Amazing game! Really enjoyed the gameplay and story."
        }
        
        response = self.make_request("POST", "/reviews", review_data, params={"user_id": user1_id})
        if not response["success"]:
            self.log(f"❌ Create review failed: {response['data']}", "ERROR")
            return False
        
        review = response["data"]
        self.test_reviews.append(review)
        self.log(f"✅ Review created: {review['rating']}/5 stars")
        
        # Create another review from user2
        review2_data = {
            "game_id": game_id,
            "rating": 3.5,
            "text": "Good game but could be better."
        }
        
        response = self.make_request("POST", "/reviews", review2_data, params={"user_id": user2_id})
        if response["success"]:
            self.test_reviews.append(response["data"])
            self.log("✅ Second review created")
        
        # Test get reviews
        self.log("Testing get reviews...")
        response = self.make_request("GET", "/reviews")
        if not response["success"]:
            self.log(f"❌ Get reviews failed: {response['data']}", "ERROR")
            return False
        
        reviews = response["data"]
        if len(reviews) == 0:
            self.log("❌ No reviews returned", "ERROR")
            return False
        self.log(f"✅ Retrieved {len(reviews)} reviews")
        
        # Test filter by user_id
        self.log("Testing filter reviews by user_id...")
        response = self.make_request("GET", "/reviews", params={"user_id": user1_id})
        if not response["success"]:
            self.log(f"❌ Filter by user_id failed: {response['data']}", "ERROR")
            return False
        
        user_reviews = response["data"]
        for review in user_reviews:
            if review["user_id"] != user1_id:
                self.log(f"❌ User filter returned wrong user's review", "ERROR")
                return False
        self.log(f"✅ User filter working, found {len(user_reviews)} reviews")
        
        # Test filter by game_id
        self.log("Testing filter reviews by game_id...")
        response = self.make_request("GET", "/reviews", params={"game_id": game_id})
        if not response["success"]:
            self.log(f"❌ Filter by game_id failed: {response['data']}", "ERROR")
            return False
        
        game_reviews = response["data"]
        for review in game_reviews:
            if review["game_id"] != game_id:
                self.log(f"❌ Game filter returned wrong game's review", "ERROR")
                return False
        self.log(f"✅ Game filter working, found {len(game_reviews)} reviews")
        
        # Test like/unlike review
        if self.test_reviews:
            review_id = self.test_reviews[0]["id"]
            self.log(f"Testing like review: {review_id}")
            
            # Like the review
            response = self.make_request("POST", f"/reviews/{review_id}/like", params={"user_id": user2_id})
            if not response["success"]:
                self.log(f"❌ Like review failed: {response['data']}", "ERROR")
                return False
            
            if not response["data"]["liked"]:
                self.log(f"❌ Review should be liked", "ERROR")
                return False
            self.log("✅ Review liked successfully")
            
            # Unlike the review
            response = self.make_request("POST", f"/reviews/{review_id}/like", params={"user_id": user2_id})
            if not response["success"]:
                self.log(f"❌ Unlike review failed: {response['data']}", "ERROR")
                return False
            
            if response["data"]["liked"]:
                self.log(f"❌ Review should be unliked", "ERROR")
                return False
            self.log("✅ Review unliked successfully")
        
        return True
    
    def test_list_endpoints(self) -> bool:
        """Test list endpoints - MEDIUM PRIORITY"""
        self.log("=== Testing List Endpoints ===")
        
        if not self.test_users or not self.test_games:
            self.log("❌ Need users and games for list testing", "ERROR")
            return False
        
        user1_id = self.test_users["user1"]["id"]
        user2_id = self.test_users["user2"]["id"]
        
        # Test creating list
        self.log("Testing create list...")
        list_data = {
            "title": "My Favorite RPGs",
            "description": "A collection of the best RPG games I've played",
            "game_ids": [self.test_games[0]["id"], self.test_games[1]["id"]],
            "public": True
        }
        
        response = self.make_request("POST", "/lists", list_data, params={"user_id": user1_id})
        if not response["success"]:
            self.log(f"❌ Create list failed: {response['data']}", "ERROR")
            return False
        
        game_list = response["data"]
        self.test_lists.append(game_list)
        self.log(f"✅ List created: {game_list['title']}")
        
        # Create private list
        private_list_data = {
            "title": "Private Wishlist",
            "description": "Games I want to play",
            "game_ids": [self.test_games[2]["id"]],
            "public": False
        }
        
        response = self.make_request("POST", "/lists", private_list_data, params={"user_id": user1_id})
        if response["success"]:
            self.test_lists.append(response["data"])
            self.log("✅ Private list created")
        
        # Test get lists
        self.log("Testing get lists...")
        response = self.make_request("GET", "/lists")
        if not response["success"]:
            self.log(f"❌ Get lists failed: {response['data']}", "ERROR")
            return False
        
        lists = response["data"]
        # Should only return public lists
        for game_list in lists:
            if not game_list["public"]:
                self.log(f"❌ Public lists query returned private list", "ERROR")
                return False
        self.log(f"✅ Retrieved {len(lists)} public lists")
        
        # Test get lists by user_id
        self.log("Testing get lists by user_id...")
        response = self.make_request("GET", "/lists", params={"user_id": user1_id})
        if not response["success"]:
            self.log(f"❌ Get user lists failed: {response['data']}", "ERROR")
            return False
        
        user_lists = response["data"]
        for game_list in user_lists:
            if game_list["user_id"] != user1_id:
                self.log(f"❌ User lists query returned wrong user's list", "ERROR")
                return False
        self.log(f"✅ Retrieved {len(user_lists)} lists for user (includes private)")
        
        # Test get list by ID
        if self.test_lists:
            list_id = self.test_lists[0]["id"]
            self.log(f"Testing get list by ID: {list_id}")
            response = self.make_request("GET", f"/lists/{list_id}")
            if not response["success"]:
                self.log(f"❌ Get list by ID failed: {response['data']}", "ERROR")
                return False
            
            game_list = response["data"]
            if game_list["id"] != list_id:
                self.log(f"❌ Wrong list returned", "ERROR")
                return False
            self.log(f"✅ Get list by ID working: {game_list['title']}")
        
        # Test update list
        if self.test_lists:
            list_id = self.test_lists[0]["id"]
            self.log(f"Testing update list: {list_id}")
            
            updated_data = {
                "title": "Updated RPG Collection",
                "description": "Updated description",
                "game_ids": [self.test_games[0]["id"]],
                "public": True
            }
            
            response = self.make_request("PUT", f"/lists/{list_id}", updated_data, params={"user_id": user1_id})
            if not response["success"]:
                self.log(f"❌ Update list failed: {response['data']}", "ERROR")
                return False
            self.log("✅ List updated successfully")
            
            # Test unauthorized update
            response = self.make_request("PUT", f"/lists/{list_id}", updated_data, params={"user_id": user2_id})
            if response["status_code"] != 403:
                self.log(f"❌ Unauthorized update should return 403, got {response['status_code']}", "ERROR")
                return False
            self.log("✅ Unauthorized update properly rejected")
        
        return True
    
    def test_social_endpoints(self) -> bool:
        """Test social endpoints - MEDIUM PRIORITY"""
        self.log("=== Testing Social Endpoints ===")
        
        if not self.test_users:
            self.log("❌ Need users for social testing", "ERROR")
            return False
        
        user1_id = self.test_users["user1"]["id"]
        user2_id = self.test_users["user2"]["id"]
        
        # Check if already following and unfollow first if needed
        response = self.make_request("GET", f"/following/{user1_id}")
        if response["success"]:
            following = response["data"]
            for follow in following:
                if follow["following_id"] == user2_id:
                    self.log("Users already following, unfollowing first...")
                    unfollow_response = self.make_request("DELETE", f"/follow/{user2_id}", params={"follower_id": user1_id})
                    if unfollow_response["success"]:
                        self.log("✅ Unfollowed existing relationship")
                    break
        
        # Test follow user
        self.log("Testing follow user...")
        response = self.make_request("POST", "/follow", params={"follower_id": user1_id, "following_id": user2_id})
        if not response["success"]:
            if response["status_code"] == 400 and "Already following" in response["data"].get("detail", ""):
                self.log("✅ Users already following (expected behavior)")
            else:
                self.log(f"❌ Follow user failed: {response['data']}", "ERROR")
                return False
        else:
            follow_id = response["data"]["id"]
            self.test_follows.append({"id": follow_id, "follower_id": user1_id, "following_id": user2_id})
            self.log(f"✅ User1 followed User2: {follow_id}")
        
        # Test self-follow prevention
        self.log("Testing self-follow prevention...")
        response = self.make_request("POST", "/follow", params={"follower_id": user1_id, "following_id": user1_id})
        if response["status_code"] != 400:
            self.log(f"❌ Self-follow should return 400, got {response['status_code']}", "ERROR")
            return False
        self.log("✅ Self-follow properly prevented")
        
        # Test duplicate follow prevention
        self.log("Testing duplicate follow prevention...")
        response = self.make_request("POST", "/follow", params={"follower_id": user1_id, "following_id": user2_id})
        if response["status_code"] != 400:
            self.log(f"❌ Duplicate follow should return 400, got {response['status_code']}", "ERROR")
            return False
        self.log("✅ Duplicate follow properly prevented")
        
        # Test get followers
        self.log("Testing get followers...")
        response = self.make_request("GET", f"/followers/{user2_id}")
        if not response["success"]:
            self.log(f"❌ Get followers failed: {response['data']}", "ERROR")
            return False
        
        followers = response["data"]
        found_follower = False
        for follower in followers:
            if follower["follower_id"] == user1_id:
                found_follower = True
                break
        
        if not found_follower:
            self.log(f"❌ Expected follower not found", "ERROR")
            return False
        self.log(f"✅ Get followers working: {len(followers)} followers")
        
        # Test get following
        self.log("Testing get following...")
        response = self.make_request("GET", f"/following/{user1_id}")
        if not response["success"]:
            self.log(f"❌ Get following failed: {response['data']}", "ERROR")
            return False
        
        following = response["data"]
        found_following = False
        for follow in following:
            if follow["following_id"] == user2_id:
                found_following = True
                break
        
        if not found_following:
            self.log(f"❌ Expected following not found", "ERROR")
            return False
        self.log(f"✅ Get following working: {len(following)} following")
        
        # Test unfollow
        self.log("Testing unfollow...")
        response = self.make_request("DELETE", f"/follow/{user2_id}", params={"follower_id": user1_id})
        if not response["success"]:
            self.log(f"❌ Unfollow failed: {response['data']}", "ERROR")
            return False
        self.log("✅ Unfollow successful")
        
        # Verify unfollow worked
        response = self.make_request("GET", f"/followers/{user2_id}")
        if response["success"]:
            followers = response["data"]
            for follower in followers:
                if follower["follower_id"] == user1_id:
                    self.log(f"❌ User should not be following after unfollow", "ERROR")
                    return False
        self.log("✅ Unfollow verified")
        
        # Re-follow for activity feed testing
        response = self.make_request("POST", "/follow", params={"follower_id": user1_id, "following_id": user2_id})
        if response["success"]:
            self.log("✅ Re-followed for activity feed testing")
        
        return True
    
    def test_activity_feed_endpoint(self) -> bool:
        """Test activity feed endpoint - MEDIUM PRIORITY"""
        self.log("=== Testing Activity Feed Endpoint ===")
        
        if not self.test_users:
            self.log("❌ Need users for activity feed testing", "ERROR")
            return False
        
        user1_id = self.test_users["user1"]["id"]
        
        # Test get activity feed
        self.log("Testing get activity feed...")
        response = self.make_request("GET", "/activity/feed", params={"user_id": user1_id})
        if not response["success"]:
            self.log(f"❌ Get activity feed failed: {response['data']}", "ERROR")
            return False
        
        activities = response["data"]
        self.log(f"✅ Retrieved {len(activities)} activities in feed")
        
        # Verify activities are sorted by created_at DESC
        if len(activities) > 1:
            for i in range(len(activities) - 1):
                current_time = activities[i]["created_at"]
                next_time = activities[i + 1]["created_at"]
                if current_time < next_time:
                    self.log(f"❌ Activities not sorted by created_at DESC", "ERROR")
                    return False
            self.log("✅ Activities properly sorted by created_at DESC")
        
        # Test pagination
        if len(activities) > 2:
            self.log("Testing activity feed pagination...")
            response = self.make_request("GET", "/activity/feed", params={"user_id": user1_id, "skip": 1, "limit": 1})
            if not response["success"] or len(response["data"]) != 1:
                self.log(f"❌ Activity feed pagination failed", "ERROR")
                return False
            self.log("✅ Activity feed pagination working")
        
        return True
    
    def test_profile_endpoints(self) -> bool:
        """Test profile endpoints - MEDIUM PRIORITY"""
        self.log("=== Testing Profile Endpoints ===")
        
        if not self.test_users:
            self.log("❌ Need users for profile testing", "ERROR")
            return False
        
        user1_id = self.test_users["user1"]["id"]
        
        # Test get profile
        self.log("Testing get profile...")
        response = self.make_request("GET", f"/profile/{user1_id}")
        if not response["success"]:
            self.log(f"❌ Get profile failed: {response['data']}", "ERROR")
            return False
        
        profile = response["data"]
        required_fields = ["id", "username", "bio", "followers_count", "following_count", "games_played"]
        for field in required_fields:
            if field not in profile:
                self.log(f"❌ Profile missing field: {field}", "ERROR")
                return False
        
        self.log(f"✅ Profile retrieved: {profile['username']}")
        self.log(f"   - Followers: {profile['followers_count']}")
        self.log(f"   - Following: {profile['following_count']}")
        self.log(f"   - Games Played: {profile['games_played']}")
        
        # Test update profile
        self.log("Testing update profile...")
        update_data = {
            "bio": "Updated bio: I love gaming!",
            "avatar_base64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
        }
        
        response = self.make_request("PUT", f"/profile/{user1_id}", params=update_data)
        if not response["success"]:
            self.log(f"❌ Update profile failed: {response['data']}", "ERROR")
            return False
        self.log("✅ Profile updated successfully")
        
        # Verify update
        response = self.make_request("GET", f"/profile/{user1_id}")
        if response["success"]:
            updated_profile = response["data"]
            if updated_profile["bio"] != update_data["bio"]:
                self.log(f"❌ Profile bio not updated", "ERROR")
                return False
            self.log("✅ Profile update verified")
        
        # Test invalid user ID
        self.log("Testing invalid user ID...")
        response = self.make_request("GET", "/profile/invalid_id")
        if response["status_code"] != 404:
            self.log(f"❌ Invalid user ID should return 404, got {response['status_code']}", "ERROR")
            return False
        self.log("✅ Invalid user ID properly handled")
        
        return True
    
    def run_all_tests(self) -> bool:
        """Run all tests in priority order"""
        self.log("🚀 Starting Gameboxd Backend API Tests")
        self.log(f"Backend URL: {self.base_url}")
        
        test_results = {}
        
        # HIGH PRIORITY TESTS
        test_results["auth"] = self.test_auth_endpoints()
        test_results["games"] = self.test_game_endpoints()
        
        # MEDIUM PRIORITY TESTS
        test_results["logs"] = self.test_game_log_endpoints()
        test_results["reviews"] = self.test_review_endpoints()
        test_results["lists"] = self.test_list_endpoints()
        test_results["social"] = self.test_social_endpoints()
        test_results["activity"] = self.test_activity_feed_endpoint()
        test_results["profile"] = self.test_profile_endpoints()
        
        # Summary
        self.log("\n" + "="*50)
        self.log("TEST SUMMARY")
        self.log("="*50)
        
        passed = 0
        total = len(test_results)
        
        for test_name, result in test_results.items():
            status = "✅ PASS" if result else "❌ FAIL"
            self.log(f"{test_name.upper()}: {status}")
            if result:
                passed += 1
        
        self.log(f"\nOverall: {passed}/{total} tests passed")
        
        if passed == total:
            self.log("🎉 All tests passed!")
            return True
        else:
            self.log("❌ Some tests failed!")
            return False

def main():
    """Main test runner"""
    tester = GameboxdAPITester()
    success = tester.run_all_tests()
    
    # Write test credentials to memory file
    if tester.test_users:
        with open("/app/memory/test_credentials.md", "w") as f:
            f.write("# Test Credentials\n")
            f.write("# Agent writes here when creating/modifying auth credentials (admin accounts, test users).\n")
            f.write("# Testing agent reads this before auth tests. Fork/continuation agents read on startup.\n\n")
            f.write("## Created Test Users:\n")
            for key, user in tester.test_users.items():
                f.write(f"- {key}: {user['email']} / {user['password']} (ID: {user['id']})\n")
    
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())