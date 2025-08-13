#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta
import uuid

class LearnLoggerAPITester:
    def __init__(self, base_url="https://learn-logger.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.created_entries = []

    def log_test(self, name, success, details=""):
        """Log test results"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ PASS: {name}")
        else:
            print(f"❌ FAIL: {name}")
        if details:
            print(f"   Details: {details}")
        print()

    def test_health_check(self):
        """Test the root endpoint"""
        try:
            response = requests.get(f"{self.api_url}/", timeout=10)
            expected = {"message": "Hello World"}
            success = response.status_code == 200 and response.json() == expected
            self.log_test("Health Check", success, 
                         f"Status: {response.status_code}, Response: {response.json()}")
            return success
        except Exception as e:
            self.log_test("Health Check", False, f"Error: {str(e)}")
            return False

    def test_create_entry(self, title_suffix=""):
        """Test creating a new entry"""
        try:
            payload = {
                "title": f"Test Entry API{title_suffix}",
                "type": "Skill",
                "date": datetime.now().isoformat(),
                "tags": ["api", "test"],
                "timeSpentMinutes": 45,
                "notes": "This is a test entry created via API"
            }
            
            response = requests.post(f"{self.api_url}/entries", json=payload, timeout=10)
            success = response.status_code == 200
            
            if success:
                entry_data = response.json()
                self.created_entries.append(entry_data["id"])
                self.log_test(f"Create Entry{title_suffix}", True, 
                             f"Created entry with ID: {entry_data['id']}")
                return entry_data["id"]
            else:
                self.log_test(f"Create Entry{title_suffix}", False, 
                             f"Status: {response.status_code}, Response: {response.text}")
                return None
                
        except Exception as e:
            self.log_test(f"Create Entry{title_suffix}", False, f"Error: {str(e)}")
            return None

    def test_list_entries(self):
        """Test listing all entries"""
        try:
            response = requests.get(f"{self.api_url}/entries", timeout=10)
            success = response.status_code == 200
            
            if success:
                entries = response.json()
                self.log_test("List Entries", True, 
                             f"Retrieved {len(entries)} entries")
                return entries
            else:
                self.log_test("List Entries", False, 
                             f"Status: {response.status_code}, Response: {response.text}")
                return []
                
        except Exception as e:
            self.log_test("List Entries", False, f"Error: {str(e)}")
            return []

    def test_update_entry(self, entry_id):
        """Test updating an entry"""
        try:
            payload = {
                "title": "Updated Test Entry",
                "notes": "This entry has been updated via API"
            }
            
            response = requests.put(f"{self.api_url}/entries/{entry_id}", json=payload, timeout=10)
            success = response.status_code == 200
            
            if success:
                updated_entry = response.json()
                self.log_test("Update Entry", True, 
                             f"Updated entry title: {updated_entry['title']}")
                return True
            else:
                self.log_test("Update Entry", False, 
                             f"Status: {response.status_code}, Response: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Update Entry", False, f"Error: {str(e)}")
            return False

    def test_delete_entry(self, entry_id):
        """Test deleting an entry"""
        try:
            response = requests.delete(f"{self.api_url}/entries/{entry_id}", timeout=10)
            success = response.status_code == 200
            
            if success:
                self.log_test("Delete Entry", True, f"Deleted entry ID: {entry_id}")
                # Remove from our tracking list
                if entry_id in self.created_entries:
                    self.created_entries.remove(entry_id)
                return True
            else:
                self.log_test("Delete Entry", False, 
                             f"Status: {response.status_code}, Response: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Delete Entry", False, f"Error: {str(e)}")
            return False

    def test_weekly_stats(self):
        """Test weekly stats endpoint"""
        try:
            response = requests.get(f"{self.api_url}/entries/weekly-stats?weeks=4", timeout=10)
            success = response.status_code == 200
            
            if success:
                stats = response.json()
                has_series = "series" in stats and isinstance(stats["series"], list)
                has_max_minutes = "maxMinutes" in stats and isinstance(stats["maxMinutes"], (int, float))
                series_length_correct = len(stats["series"]) == 4
                
                success = has_series and has_max_minutes and series_length_correct
                self.log_test("Weekly Stats", success, 
                             f"Series length: {len(stats['series'])}, Max minutes: {stats['maxMinutes']}")
                return stats
            else:
                self.log_test("Weekly Stats", False, 
                             f"Status: {response.status_code}, Response: {response.text}")
                return {}
                
        except Exception as e:
            self.log_test("Weekly Stats", False, f"Error: {str(e)}")
            return {}

    def test_status_endpoints(self):
        """Test status check endpoints"""
        try:
            # Test create status
            payload = {"client_name": "test_client"}
            response = requests.post(f"{self.api_url}/status", json=payload, timeout=10)
            create_success = response.status_code == 200
            
            # Test get status
            response = requests.get(f"{self.api_url}/status", timeout=10)
            get_success = response.status_code == 200
            
            success = create_success and get_success
            self.log_test("Status Endpoints", success, 
                         f"Create: {create_success}, Get: {get_success}")
            return success
            
        except Exception as e:
            self.log_test("Status Endpoints", False, f"Error: {str(e)}")
            return False

    def cleanup_created_entries(self):
        """Clean up any entries created during testing"""
        print("🧹 Cleaning up created entries...")
        for entry_id in self.created_entries[:]:
            self.test_delete_entry(entry_id)

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Learn Logger API Tests")
        print(f"📍 Testing against: {self.api_url}")
        print("=" * 50)
        
        # Test basic health check
        if not self.test_health_check():
            print("❌ Health check failed - stopping tests")
            return False
        
        # Test status endpoints
        self.test_status_endpoints()
        
        # Test entry CRUD operations
        entry_id = self.test_create_entry(" 1")
        if entry_id:
            # Test listing entries
            entries = self.test_list_entries()
            
            # Verify our entry is in the list
            found_entry = any(e["id"] == entry_id for e in entries)
            self.log_test("Entry in List", found_entry, 
                         f"Created entry found in list: {found_entry}")
            
            # Test update
            self.test_update_entry(entry_id)
            
            # Test delete
            self.test_delete_entry(entry_id)
            
            # Verify entry is deleted
            entries_after_delete = self.test_list_entries()
            entry_deleted = not any(e["id"] == entry_id for e in entries_after_delete)
            self.log_test("Entry Deleted", entry_deleted, 
                         f"Entry removed from list: {entry_deleted}")
        
        # Test weekly stats
        self.test_weekly_stats()
        
        # Create another entry for stats testing
        stats_entry_id = self.test_create_entry(" Stats")
        if stats_entry_id:
            # Test stats again to see if it includes our new entry
            stats = self.test_weekly_stats()
            
        # Clean up any remaining entries
        self.cleanup_created_entries()
        
        # Print final results
        print("=" * 50)
        print(f"📊 Final Results: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print(f"⚠️  {self.tests_run - self.tests_passed} tests failed")
            return False

def main():
    tester = LearnLoggerAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())