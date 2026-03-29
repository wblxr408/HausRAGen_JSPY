import requests
import json
import time
import csv
import random
from typing import Dict, List, Optional

class IFTTTCrawler:
    def __init__(self):
        self.base_url = "https://ifttt.com/api/v3/graph"
        self.headers = {
            'Content-Type': 'application/json; charset=utf-8',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        self.query = """
        query($applet_id:String!){
            applet(id:$applet_id){
                id  
                name  
                description  
                published  
                archived  
                filter_code  
                channel_id  
                applet_trigger{
                    channel_module_name  
                    module_name  
                    fields{
                        name  
                        custom_label  
                        hidden  
                        default_value_json
                    }
                }
                applet_actions{
                    channel_module_name  
                    module_name  
                    fields{
                        name  
                        custom_label  
                        hidden  
                        default_value_json
                    }
                }
                applet_queries{
                    channel_module_name  
                    module_name  
                    fields{
                        name  
                        custom_label  
                        hidden  
                        default_value_json
                    }
                }
            }
        }
        """
    
    def fetch_applet(self, applet_id: str) -> Optional[Dict]:
        payload = {
            "query": self.query,
            "variables": {
                "applet_id": applet_id
            }
        }
        
        try:
            response = requests.post(
                self.base_url,
                headers=self.headers,
                json=payload,
                timeout=30
            )
            response.raise_for_status()
            
            data = response.json()
        
            if 'errors' in data:
                print(f"Error fetching applet {applet_id}: {data['errors']}")
                return None
            
            return data.get('data', {}).get('applet')
            
        except requests.exceptions.RequestException as e:
            print(f"Request failed for applet {applet_id}: {e}")
            return None
    
    def read_applet_ids_from_csv(self, filename: str) -> List[str]:
        applet_ids = []
        
        try:
            with open(filename, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    if 'id' in row and row['id'].strip():
                        applet_ids.append(row['id'].strip())
            
            print(f"Read {len(applet_ids)} applet IDs from {filename}")
            return applet_ids
            
        except FileNotFoundError:
            print(f"File {filename} not found")
            return []
        except Exception as e:
            print(f"Error reading CSV file: {e}")
            return []
    
    def flatten_applet_data(self, applet_data: Dict) -> Dict:
        flattened = {
            'id': applet_data.get('id', ''),
            'name': applet_data.get('name', ''),
            'description': applet_data.get('description', ''),
            'published': applet_data.get('published', ''),
            'archived': applet_data.get('archived', ''),
            'filter_code': applet_data.get('filter_code', ''),
            'channel_id': applet_data.get('channel_id', ''),
        }
        
        trigger = applet_data.get('applet_trigger', {})
        if trigger:
            flattened['trigger_channel_module_name'] = trigger.get('channel_module_name', '')
            flattened['trigger_module_name'] = trigger.get('module_name', '')
            flattened['trigger_fields'] = json.dumps(trigger.get('fields', []), ensure_ascii=False)
        else:
            flattened['trigger_channel_module_name'] = ''
            flattened['trigger_module_name'] = ''
            flattened['trigger_fields'] = ''
        
        actions = applet_data.get('applet_actions', [])
        flattened['actions'] = json.dumps(actions, ensure_ascii=False)
        flattened['actions_count'] = len(actions)
        
        queries = applet_data.get('applet_queries', [])
        flattened['queries'] = json.dumps(queries, ensure_ascii=False)
        flattened['queries_count'] = len(queries)
        
        return flattened
    
    def fetch_multiple_applets(self, applet_ids: List[str], output_file: str = "output/applet_details.txt") -> List[Dict]:
        results = []
        
        for i, applet_id in enumerate(applet_ids):
            print(f"Fetching applet {i+1}/{len(applet_ids)}: {applet_id}")
            
            data = self.fetch_applet(applet_id)
            
            if data:
                flattened_data = self.flatten_applet_data(data)
                results.append(flattened_data)
                
                with open(output_file, 'a', encoding='utf-8') as f:
                    f.write(f"{flattened_data}\n")
                print(f"✓ Successfully fetched applet: {data.get('name', 'Unknown')}")
            else:
                print(f"✗ Failed to fetch applet: {applet_id}")
            
            if i < len(applet_ids) - 1:
                delay = random.uniform(4, 10)
                print(f"Waiting {delay:.2f} seconds...")
                time.sleep(delay)
        
        return results
    
    def save_to_csv(self, data: List[Dict], filename: str = "output/applets_data.csv"):
        if not data:
            print("No data to save")
            return
        
        fieldnames = set()
        for item in data:
            fieldnames.update(item.keys())
        
        fieldnames = sorted(list(fieldnames))
        
        try:
            with open(filename, 'w', encoding='utf-8', newline='') as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(data)
            
            print(f"Data saved to {filename}")
            print(f"Total records: {len(data)}")
            
        except Exception as e:
            print(f"Error saving to CSV: {e}")

if __name__ == "__main__":
    crawler = IFTTTCrawler()
    
    input_csv = "data/iot_rules.csv"
    applet_ids = crawler.read_applet_ids_from_csv(input_csv)
    
    if not applet_ids:
        print("No applet IDs found. Exiting...")
        exit()
    
    print(f"\nStarting to fetch {len(applet_ids)} applets...")
    all_data = crawler.fetch_multiple_applets(applet_ids)
    
    output_csv = "output/ifttt_applets.csv"
    crawler.save_to_csv(all_data, output_csv)

    print(f"\n{'='*50}")
    print(f"Total applets fetched: {len(all_data)}/{len(applet_ids)}")
    print(f"Success rate: {len(all_data)/len(applet_ids)*100:.2f}%")
    print(f"{'='*50}")