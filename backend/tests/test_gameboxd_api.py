"""
Comprehensive backend API tests for Gameboxd
Tests: Auth, Games, Logs, Reviews, Lists, Profile, Social, Activity
"""
import pytest
import requests
import os
from pathlib import Path

# Load BASE_URL from frontend .env file
frontend_env_path = Path(__file__).parent.parent.parent / 'frontend' / '.env'
BASE_URL = ''
if frontend_env_path.exists():
    with open(frontend_env_path) as f:
        for line in f:
            if line.startswith('EXPO_PUBLIC_BACKEND_URL='):
                BASE_URL = line.split('=', 1)[1].strip()
                break

if not BASE_URL:
    BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', '')

BASE_URL = BASE_URL.rstrip('/')

# Test data - using existing test credentials
TEST_USER_1 = {
    "email": "test@gameboxd.com",
    "password": "test123",
    "username": "testuser"
}

TEST_USER_2 = {
    "email": "user2@gameboxd.com",
    "password": "test123",
    "username": "user2"
}

@pytest.fixture
def api_client():
    """Shared requests session"""
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

@pytest.fixture
def test_users(api_client):
    """Login with existing test users and return their IDs"""
    users = {}
    
    # Login user 1
    try:
        login_response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_USER_1['email'],
            "password": TEST_USER_1['password']
        })
        if login_response.status_code == 200:
            data = login_response.json()
            users['user1_id'] = data['user_id']
            users['user1_username'] = data.get('username', TEST_USER_1['username'])
        else:
            pytest.skip(f"User1 login failed: {login_response.status_code}")
    except Exception as e:
        pytest.skip(f"Failed to login user1: {e}")
    
    # Login user 2
    try:
        login_response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_USER_2['email'],
            "password": TEST_USER_2['password']
        })
        if login_response.status_code == 200:
            data = login_response.json()
            users['user2_id'] = data['user_id']
            users['user2_username'] = data.get('username', TEST_USER_2['username'])
        else:
            # Try to create user2 if doesn't exist
            register_response = api_client.post(f"{BASE_URL}/api/auth/register", json=TEST_USER_2)
            if register_response.status_code in [200, 201]:
                data = register_response.json()
                users['user2_id'] = data['user_id']
                users['user2_username'] = data.get('username', TEST_USER_2['username'])
    except Exception as e:
        pytest.skip(f"Failed to login/create user2: {e}")
    
    return users

@pytest.fixture
def game_ids(api_client):
    """Get game IDs from seeded games"""
    response = api_client.get(f"{BASE_URL}/api/games?limit=6")
    assert response.status_code == 200
    games = response.json()
    assert len(games) >= 1, "No games found, seed data missing"
    return [game['id'] for game in games]


# ========== AUTH TESTS ==========
class TestAuth:
    """Authentication endpoint tests"""
    
    def test_register_new_user(self, api_client):
        """Test user registration with unique email"""
        import time
        unique_email = f"newuser_{int(time.time())}@gameboxd.test"
        response = api_client.post(f"{BASE_URL}/api/auth/register", json={
            "email": unique_email,
            "password": "testpass123",
            "username": f"newuser_{int(time.time())}"
        })
        assert response.status_code in [200, 201]
        data = response.json()
        assert "user_id" in data
        assert "username" in data
        assert data['user_id'] is not None
    
    def test_register_duplicate_email(self, api_client, test_users):
        """Test registration with existing email fails"""
        response = api_client.post(f"{BASE_URL}/api/auth/register", json=TEST_USER_1)
        assert response.status_code == 400
        assert "already registered" in response.json()['detail'].lower()
    
    def test_login_success(self, api_client, test_users):
        """Test successful login"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_USER_1['email'],
            "password": TEST_USER_1['password']
        })
        assert response.status_code == 200
        data = response.json()
        assert "user_id" in data
        assert "username" in data
        assert data['user_id'] == test_users['user1_id']
    
    def test_login_invalid_credentials(self, api_client):
        """Test login with wrong password"""
        response = api_client.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_USER_1['email'],
            "password": "wrongpassword"
        })
        assert response.status_code == 401
        assert "invalid" in response.json()['detail'].lower()


# ========== GAME TESTS ==========
class TestGames:
    """Game endpoint tests"""
    
    def test_get_games_list(self, api_client):
        """Test fetching games list"""
        response = api_client.get(f"{BASE_URL}/api/games")
        assert response.status_code == 200
        games = response.json()
        assert isinstance(games, list)
        assert len(games) > 0
        
        # Verify game structure
        game = games[0]
        assert 'id' in game
        assert 'title' in game
        assert 'cover_url' in game
        assert 'genres' in game
        assert 'avg_rating' in game
    
    def test_get_games_with_pagination(self, api_client):
        """Test games pagination"""
        response = api_client.get(f"{BASE_URL}/api/games?skip=0&limit=2")
        assert response.status_code == 200
        games = response.json()
        assert len(games) <= 2
    
    def test_get_games_by_genre(self, api_client):
        """Test filtering games by genre"""
        response = api_client.get(f"{BASE_URL}/api/games?genre=Action")
        assert response.status_code == 200
        games = response.json()
        assert isinstance(games, list)
        # Verify all games have Action genre
        for game in games:
            assert 'Action' in game['genres']
    
    def test_get_single_game(self, api_client, game_ids):
        """Test fetching single game by ID"""
        game_id = game_ids[0]
        response = api_client.get(f"{BASE_URL}/api/games/{game_id}")
        assert response.status_code == 200
        game = response.json()
        assert game['id'] == game_id
        assert 'title' in game
        assert 'description' in game
        assert 'developer' in game
    
    def test_get_invalid_game(self, api_client):
        """Test fetching non-existent game"""
        response = api_client.get(f"{BASE_URL}/api/games/invalid_id_12345")
        assert response.status_code == 404


# ========== GAME LOG TESTS ==========
class TestGameLogs:
    """Game log (library) endpoint tests"""
    
    def test_create_game_log(self, api_client, test_users, game_ids):
        """Test creating a game log"""
        user_id = test_users['user1_id']
        game_id = game_ids[0]
        
        response = api_client.post(f"{BASE_URL}/api/logs?user_id={user_id}", json={
            "game_id": game_id,
            "status": "playing",
            "rating": 4.5,
            "hours_played": 10
        })
        assert response.status_code == 200
        log = response.json()
        assert log['game_id'] == game_id
        assert log['status'] == "playing"
        assert log['rating'] == 4.5
        
        # Verify persistence with GET
        get_response = api_client.get(f"{BASE_URL}/api/logs/user/{user_id}")
        assert get_response.status_code == 200
        logs = get_response.json()
        assert any(l['game_id'] == game_id for l in logs)
    
    def test_update_existing_log(self, api_client, test_users, game_ids):
        """Test updating an existing game log"""
        user_id = test_users['user1_id']
        game_id = game_ids[1]
        
        # Create initial log
        api_client.post(f"{BASE_URL}/api/logs?user_id={user_id}", json={
            "game_id": game_id,
            "status": "playing"
        })
        
        # Update to played
        response = api_client.post(f"{BASE_URL}/api/logs?user_id={user_id}", json={
            "game_id": game_id,
            "status": "played",
            "rating": 5.0
        })
        assert response.status_code == 200
        log = response.json()
        assert log['status'] == "played"
        assert log['rating'] == 5.0
    
    def test_get_user_logs(self, api_client, test_users):
        """Test fetching user's game logs"""
        user_id = test_users['user1_id']
        response = api_client.get(f"{BASE_URL}/api/logs/user/{user_id}")
        assert response.status_code == 200
        logs = response.json()
        assert isinstance(logs, list)
    
    def test_get_user_logs_by_status(self, api_client, test_users, game_ids):
        """Test filtering logs by status"""
        user_id = test_users['user1_id']
        game_id = game_ids[2]
        
        # Create a played log
        api_client.post(f"{BASE_URL}/api/logs?user_id={user_id}", json={
            "game_id": game_id,
            "status": "played"
        })
        
        response = api_client.get(f"{BASE_URL}/api/logs/user/{user_id}?status=played")
        assert response.status_code == 200
        logs = response.json()
        for log in logs:
            assert log['status'] == "played"


# ========== REVIEW TESTS ==========
class TestReviews:
    """Review endpoint tests"""
    
    def test_create_review(self, api_client, test_users, game_ids):
        """Test creating a review"""
        user_id = test_users['user1_id']
        game_id = game_ids[0]
        
        response = api_client.post(f"{BASE_URL}/api/reviews?user_id={user_id}", json={
            "game_id": game_id,
            "rating": 4.5,
            "text": "Amazing game! Loved every moment of it."
        })
        assert response.status_code == 200
        review = response.json()
        assert review['game_id'] == game_id
        assert review['rating'] == 4.5
        assert review['text'] == "Amazing game! Loved every moment of it."
        assert review['username'] == test_users['user1_username']
        
        # Verify persistence
        get_response = api_client.get(f"{BASE_URL}/api/reviews?user_id={user_id}")
        assert get_response.status_code == 200
        reviews = get_response.json()
        assert any(r['game_id'] == game_id for r in reviews)
    
    def test_get_all_reviews(self, api_client):
        """Test fetching all reviews"""
        response = api_client.get(f"{BASE_URL}/api/reviews")
        assert response.status_code == 200
        reviews = response.json()
        assert isinstance(reviews, list)
    
    def test_get_reviews_by_user(self, api_client, test_users):
        """Test fetching reviews by user"""
        user_id = test_users['user1_id']
        response = api_client.get(f"{BASE_URL}/api/reviews?user_id={user_id}")
        assert response.status_code == 200
        reviews = response.json()
        for review in reviews:
            assert review['user_id'] == user_id
    
    def test_get_reviews_by_game(self, api_client, game_ids):
        """Test fetching reviews for a specific game"""
        game_id = game_ids[0]
        response = api_client.get(f"{BASE_URL}/api/reviews?game_id={game_id}")
        assert response.status_code == 200
        reviews = response.json()
        for review in reviews:
            assert review['game_id'] == game_id
    
    def test_like_review(self, api_client, test_users, game_ids):
        """Test liking a review"""
        user1_id = test_users['user1_id']
        user2_id = test_users['user2_id']
        game_id = game_ids[1]
        
        # Create review by user1
        create_response = api_client.post(f"{BASE_URL}/api/reviews?user_id={user1_id}", json={
            "game_id": game_id,
            "rating": 5.0,
            "text": "Perfect game!"
        })
        review_id = create_response.json()['id']
        
        # User2 likes the review
        like_response = api_client.post(f"{BASE_URL}/api/reviews/{review_id}/like?user_id={user2_id}")
        assert like_response.status_code == 200
        data = like_response.json()
        assert data['liked'] == True
        assert data['likes_count'] >= 1
        
        # Unlike
        unlike_response = api_client.post(f"{BASE_URL}/api/reviews/{review_id}/like?user_id={user2_id}")
        assert unlike_response.status_code == 200
        data = unlike_response.json()
        assert data['liked'] == False


# ========== LIST TESTS ==========
class TestLists:
    """Game list endpoint tests"""
    
    def test_create_list(self, api_client, test_users, game_ids):
        """Test creating a game list"""
        user_id = test_users['user1_id']
        
        response = api_client.post(f"{BASE_URL}/api/lists?user_id={user_id}", json={
            "title": "Best RPGs of 2024",
            "description": "My favorite RPG games",
            "game_ids": [game_ids[0], game_ids[1]],
            "public": True
        })
        assert response.status_code == 200
        game_list = response.json()
        assert game_list['title'] == "Best RPGs of 2024"
        assert len(game_list['game_ids']) == 2
        
        # Verify persistence
        get_response = api_client.get(f"{BASE_URL}/api/lists?user_id={user_id}")
        assert get_response.status_code == 200
        lists = get_response.json()
        assert any(l['title'] == "Best RPGs of 2024" for l in lists)
    
    def test_get_public_lists(self, api_client):
        """Test fetching public lists"""
        response = api_client.get(f"{BASE_URL}/api/lists")
        assert response.status_code == 200
        lists = response.json()
        assert isinstance(lists, list)
    
    def test_get_single_list(self, api_client, test_users, game_ids):
        """Test fetching a single list with full game data"""
        user_id = test_users['user1_id']
        
        # Create list
        create_response = api_client.post(f"{BASE_URL}/api/lists?user_id={user_id}", json={
            "title": "Test List Detail",
            "description": "Testing list detail endpoint",
            "game_ids": [game_ids[0]],
            "public": True
        })
        list_id = create_response.json()['id']
        
        # Get list detail
        response = api_client.get(f"{BASE_URL}/api/lists/{list_id}")
        assert response.status_code == 200
        game_list = response.json()
        assert 'games' in game_list
        assert len(game_list['games']) == 1
    
    def test_update_list(self, api_client, test_users, game_ids):
        """Test updating a list"""
        user_id = test_users['user1_id']
        
        # Create list
        create_response = api_client.post(f"{BASE_URL}/api/lists?user_id={user_id}", json={
            "title": "Original Title",
            "description": "Original description",
            "game_ids": [game_ids[0]],
            "public": True
        })
        list_id = create_response.json()['id']
        
        # Update list
        update_response = api_client.put(f"{BASE_URL}/api/lists/{list_id}?user_id={user_id}", json={
            "title": "Updated Title",
            "description": "Updated description",
            "game_ids": [game_ids[0], game_ids[1]],
            "public": True
        })
        assert update_response.status_code == 200
        
        # Verify update
        get_response = api_client.get(f"{BASE_URL}/api/lists/{list_id}")
        updated_list = get_response.json()
        assert updated_list['title'] == "Updated Title"
        assert len(updated_list['game_ids']) == 2
    
    def test_update_list_unauthorized(self, api_client, test_users, game_ids):
        """Test that users can't update other users' lists"""
        user1_id = test_users['user1_id']
        user2_id = test_users['user2_id']
        
        # User1 creates list
        create_response = api_client.post(f"{BASE_URL}/api/lists?user_id={user1_id}", json={
            "title": "User1's List",
            "description": "Test",
            "game_ids": [game_ids[0]],
            "public": True
        })
        list_id = create_response.json()['id']
        
        # User2 tries to update
        update_response = api_client.put(f"{BASE_URL}/api/lists/{list_id}?user_id={user2_id}", json={
            "title": "Hacked Title",
            "description": "Test",
            "game_ids": [game_ids[0]],
            "public": True
        })
        assert update_response.status_code == 403


# ========== PROFILE TESTS ==========
class TestProfile:
    """Profile endpoint tests"""
    
    def test_get_profile(self, api_client, test_users):
        """Test fetching user profile"""
        user_id = test_users['user1_id']
        response = api_client.get(f"{BASE_URL}/api/profile/{user_id}")
        assert response.status_code == 200
        profile = response.json()
        assert profile['id'] == user_id
        assert 'username' in profile
        assert 'followers_count' in profile
        assert 'following_count' in profile
        assert 'games_played' in profile
        assert 'reviews_count' in profile
        assert 'password_hash' not in profile  # Should be excluded
    
    def test_get_invalid_profile(self, api_client):
        """Test fetching non-existent profile"""
        response = api_client.get(f"{BASE_URL}/api/profile/invalid_id_12345")
        assert response.status_code == 404
    
    def test_update_profile(self, api_client, test_users):
        """Test updating user profile"""
        user_id = test_users['user1_id']
        
        response = api_client.put(f"{BASE_URL}/api/profile/{user_id}?bio=Updated+bio&avatar_url=https://example.com/avatar.png")
        assert response.status_code == 200
        
        # Verify update
        get_response = api_client.get(f"{BASE_URL}/api/profile/{user_id}")
        profile = get_response.json()
        assert profile['bio'] == "Updated bio"


# ========== SOCIAL TESTS ==========
class TestSocial:
    """Social (follow) endpoint tests"""
    
    def test_follow_user(self, api_client, test_users):
        """Test following a user"""
        user1_id = test_users['user1_id']
        user2_id = test_users['user2_id']
        
        response = api_client.post(f"{BASE_URL}/api/follow?follower_id={user1_id}&following_id={user2_id}")
        assert response.status_code == 200
        
        # Verify follow relationship
        followers_response = api_client.get(f"{BASE_URL}/api/followers/{user2_id}")
        followers = followers_response.json()
        assert any(f['follower_id'] == user1_id for f in followers)
    
    def test_follow_self_fails(self, api_client, test_users):
        """Test that users can't follow themselves"""
        user_id = test_users['user1_id']
        response = api_client.post(f"{BASE_URL}/api/follow?follower_id={user_id}&following_id={user_id}")
        assert response.status_code == 400
    
    def test_unfollow_user(self, api_client, test_users):
        """Test unfollowing a user"""
        user1_id = test_users['user1_id']
        user2_id = test_users['user2_id']
        
        # Clean up any existing follow relationship first (test isolation)
        api_client.delete(f"{BASE_URL}/api/follow/{user2_id}?follower_id={user1_id}")
        
        # Follow first
        follow_response = api_client.post(f"{BASE_URL}/api/follow?follower_id={user1_id}&following_id={user2_id}")
        assert follow_response.status_code == 200
        
        # Unfollow
        response = api_client.delete(f"{BASE_URL}/api/follow/{user2_id}?follower_id={user1_id}")
        assert response.status_code == 200
        
        # Verify unfollow
        followers_response = api_client.get(f"{BASE_URL}/api/followers/{user2_id}")
        followers = followers_response.json()
        assert not any(f['follower_id'] == user1_id for f in followers)
    
    def test_get_followers(self, api_client, test_users):
        """Test getting user's followers"""
        user_id = test_users['user2_id']
        response = api_client.get(f"{BASE_URL}/api/followers/{user_id}")
        assert response.status_code == 200
        followers = response.json()
        assert isinstance(followers, list)
    
    def test_get_following(self, api_client, test_users):
        """Test getting users that a user follows"""
        user_id = test_users['user1_id']
        response = api_client.get(f"{BASE_URL}/api/following/{user_id}")
        assert response.status_code == 200
        following = response.json()
        assert isinstance(following, list)


# ========== ACTIVITY TESTS ==========
class TestActivity:
    """Activity feed endpoint tests"""
    
    def test_get_activity_feed(self, api_client, test_users):
        """Test fetching user's activity feed"""
        user_id = test_users['user1_id']
        response = api_client.get(f"{BASE_URL}/api/activity/feed?user_id={user_id}")
        assert response.status_code == 200
        activities = response.json()
        assert isinstance(activities, list)
    
    def test_get_global_activity(self, api_client):
        """Test fetching global activity feed"""
        response = api_client.get(f"{BASE_URL}/api/activity/global")
        assert response.status_code == 200
        activities = response.json()
        assert isinstance(activities, list)
