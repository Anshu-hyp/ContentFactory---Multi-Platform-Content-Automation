import openai
import requests
from datetime import datetime, timedelta
import json
import sqlite3
from typing import Dict, List
from PIL import Image
import io
import base64
import tweepy
from facebook import GraphAPI

class ContentFactory:
    def __init__(self, api_key: str):
        openai.api_key = api_key
        self.db_path = "contentfactory.db"
        self.init_database()
        self.platforms = {}

    def init_database(self):
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()

        c.execute("""CREATE TABLE IF NOT EXISTS content (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT,
            content TEXT,
            image_url TEXT,
            platforms JSON,
            scheduled_time TIMESTAMP,
            posted_time TIMESTAMP,
            status TEXT,
            engagement JSON
        )""")

        c.execute("""CREATE TABLE IF NOT EXISTS campaigns (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            goal TEXT,
            target_audience TEXT,
            content_ideas JSON,
            created_at TIMESTAMP
        )""")

        conn.commit()
        conn.close()

    def generate_content_ideas(self, topic: str, count: int = 5) -> List[Dict]:
        prompt = f"Generate {count} social media content ideas about {topic} in JSON."
        response = openai.ChatCompletion.create(
            model="gpt-4",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.8
        )
        return json.loads(response.choices[0].message.content)

    def generate_caption(self, topic: str, platform: str) -> str:
        prompt = f"Write a {platform}-optimized caption about {topic}."
        response = openai.ChatCompletion.create(
            model="gpt-4",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7
        )
        return response.choices[0].message.content

    def generate_image(self, prompt: str) -> bytes:
        response = openai.Image.create(
            prompt=prompt,
            n=1,
            size="1024x1024"
        )
        image_url = response["data"][0]["url"]
        return requests.get(image_url).content

    def optimize_image_for_platform(self, image_data: bytes, platform: str) -> bytes:
        sizes = {
            "twitter": (1200, 675),
            "facebook": (1200, 630),
            "instagram": (1080, 1080),
            "linkedin": (1200, 627)
        }
        img = Image.open(io.BytesIO(image_data))
        img = img.resize(sizes.get(platform, (1200, 675)))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=85)
        return buf.getvalue()

    def create_content(self, topic: str, platforms: List[str]) -> Dict:
        data = {"topic": topic, "platforms": {}}
        for platform in platforms:
            caption = self.generate_caption(topic, platform)
            image = self.generate_image(f"{topic} social media post")
            optimized = self.optimize_image_for_platform(image, platform)
            data["platforms"][platform] = {
                "caption": caption,
                "image": base64.b64encode(optimized).decode()
            }
        return data

    def schedule_content(self, content_data: Dict, scheduled_time: datetime):
        conn = sqlite3.connect(self.db_path)
        c = conn.cursor()
        for platform, data in content_data["platforms"].items():
            c.execute("""INSERT INTO content
                (title, content, platforms, scheduled_time, status)
                VALUES (?, ?, ?, ?, ?)""",
                (content_data["topic"], data["caption"],
                 json.dumps([platform]), scheduled_time, "scheduled"))
        conn.commit()
        conn.close()

if __name__ == "__main__":
    factory = ContentFactory(api_key="your-openai-api-key")
    ideas = factory.generate_content_ideas("AI automation", 3)
    print(ideas)
