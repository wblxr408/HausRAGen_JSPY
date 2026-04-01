/**
 * Ground truth dataset for HausRAGen benchmark.
 * Maps natural-language queries to actual alias names from Enhanced TAP.txt.
 * Rules source: HausRAGen/dataSet/enhanced TAP/Enhanced TAP.txt (100 rules)
 */
module.exports = {

    /** Rules alias → index (1-based for readability) */
    ALL_ALIASES: [
        '门锁状态检测', '门锁异常告警', '远程锁定门锁', '进门自动开灯', '晨起自动开灯',
        '晨起窗帘开启', '温度过高开空调', '温度过低开暖气', '运动检测开灯', '运动检测后延迟关灯',
        '夜间模式开小灯', '夜间起身感应灯', '离开家关闭所有灯', '回家自动开灯', '能耗过高提醒',
        '湿度过高除湿', '浪漫灯光场景', '日出打开窗帘', '日落关闭窗帘', '定时清洁任务',
        '空气质量差净化', '窗户打开关空调', '观影模式', '访客门铃通知', '睡觉模式',
        '洗衣机完成通知', '厨房烟雾告警', '书房专注模式', '雨量检测关窗', '阳台光照调节',
        '人来即开', '人来渐亮', '离家模式', '回家模式', '厨房料理模式',
        '二氧化碳过高通风', '电视关闭调暗灯', '冰箱门未关提醒', '饮水机水温提醒', '宠物喂食定时',
        '阳台门打开告警', '书房午休模式', '水浸检测告警', '主人离家播报', '主人回家播报',
        '浴霸暖风预热', '车库门状态监控', '空调能耗报告', '植物浇水提醒', '晚安模式',
        '紧急求助按钮', '燃气泄漏告警', '入侵检测告警', '晚归自动开玄关灯', '阳光直射遮阳',
        '阳台自动灌溉', '宠物饮水机提醒', '午间窗帘调节', '访客临时密码生成', '客厅有人延长开灯',
        '电视播放时调暗背景灯', '电视暂停时恢复灯光', '低音背景音乐模式', '投影仪模式', '音响闹钟唤醒',
        '早新闻播报', 'PM2.5超标净化', '甲醛超标告警', '舒适度自动调温', '书房逗留超时提醒',
        '车到家提醒', '电动车充电完成通知', '离家入侵检测布防', '回家自动撤防', '智能插座定时关闭',
        '延迟关灯场景', '湿度过低加湿', '儿童房温湿度监测', '宠物喂食晚间补充', '车库温度过高通风',
        '地下室湿度监控', '周末大扫除模式', '窗户全部关闭总检', '家庭影院K歌模式', '音乐派对模式',
        '阳台安防入侵检测', '露台花园灌溉', '书房离开延时关灯', '厨房离开延时关灯', '热水器定时加热',
        '热水器保温定时关闭', '洗碗机完成通知', '干衣机完成通知', '宠物摄像头移动侦测', '血压计数据记录',
        '室内甲醛持续监测', '智能调光跟随自然光', '定时关闭家中电器', '语音播报天气早知道', '综合晚安自动化',
    ],

    /** RAG retrieval benchmark — query → exact or approximate alias match */
    RETRIEVAL_BM: [
        // Exact / near-exact matches
        { q: '早上7点自动打开卧室灯',   alias: '晨起自动开灯',   mq: 'exact' },
        { q: '温度高于28度时打开空调',    alias: '温度过高开空调',  mq: 'exact' },
        { q: '晚上10点关闭所有灯光',     alias: '离开家关闭所有灯', mq: 'approx' },
        { q: '检测到运动时打开客厅灯',    alias: '运动检测开灯',   mq: 'exact' },
        { q: '日落时关闭窗帘',          alias: '日落关闭窗帘',   mq: 'exact' },
        { q: '离家时关闭所有灯光和电器',  alias: '离家模式',       mq: 'approx' },
        { q: '门锁被打开时发送通知',     alias: '门锁状态检测',   mq: 'exact' },
        { q: '回家时打开玄关灯',         alias: '回家自动开灯',    mq: 'exact' },
        { q: '空调温度低于22度时关闭',    alias: '温度过低开暖气', mq: 'approx' },
        { q: '早上打开窗帘和灯',         alias: '晨起窗帘开启',    mq: 'partial' },
        { q: '检测到有人闯入时报警',      alias: '入侵检测告警',   mq: 'exact' },
        { q: '光照变暗时自动开灯',        alias: '人来即开',       mq: 'approx' },
        { q: '湿度高于70%时开启除湿机',   alias: '湿度过高除湿',   mq: 'exact' },
        { q: '阳台门打开时打开落地灯',    alias: '阳台门打开告警', mq: 'approx' },
        { q: '下午5点自动开启傍晚模式',   alias: '回家模式',       mq: 'approx' },
        // No matching rule
        { q: '厨房活动时打开厨房灯',      alias: null,            mq: 'none' },
        { q: '温度低于18度时开启地暖',    alias: '温度过低开暖气', mq: 'exact' },
        { q: '日出时打开卧室窗帘',       alias: '日出打开窗帘',    mq: 'exact' },
        { q: '离家5分钟后确认关闭所有灯', alias: '离开家关闭所有灯', mq: 'approx' },
        { q: '晚上11点进入睡眠模式',      alias: '睡觉模式',       mq: 'exact' },
        // No matching rule
        { q: '有人按门铃时播放音乐',      alias: null,            mq: 'none' },
        { q: '室温超过30度时强力制冷',    alias: '温度过高开空调',  mq: 'exact' },
        { q: '日落后30分钟开灯',         alias: '夜间模式开小灯', mq: 'approx' },
        { q: '检测到漏水时关闭水阀并报警', alias: '水浸检测告警',   mq: 'exact' },
        { q: '定时早上6点半播放起床音乐',  alias: '音响闹钟唤醒',   mq: 'approx' },
        { q: '离家模式一键关闭所有设备',  alias: '离家模式',        mq: 'exact' },
        { q: '晚上进入影院模式调暗灯光',   alias: '观影模式',        mq: 'approx' },
        { q: '有人离开后关闭空调',        alias: '窗户打开关空调',  mq: 'approx' },
        { q: '下午3点关闭书房电器',       alias: '书房专注模式',    mq: 'approx' },
        { q: '检测到窗户打开时关闭空调',  alias: '窗户打开关空调',  mq: 'exact' },
    ],

    /** Scene generation benchmark — natural scene description */
    GENERATION_BM: [
        { s: '当时间到达07:00时，自动打开卧室灯' },
        { s: '室温高于28度时自动打开空调制冷' },
        { s: '当手机设备追踪器状态变为not_home时，关闭所有灯' },
        { s: '日落后自动关闭所有窗帘' },
        { s: '检测到水泄漏时关闭水阀并发送通知' },
    ],

    /** CodeBLEU reference pairs — ref = original, cand = compressed */
    CODEBLEU_BM: [
        {
            name: '晨起灯光',
            ref: 'alias: Morning Light\ntrigger:\n  platform: time\n  at: "07:00"\naction:\n  service: light.turn_on',
        },
        {
            name: '温度控制',
            ref: 'alias: Temperature Control\ntrigger:\n  platform: numeric_state\n  entity_id: sensor.temperature\naction:\n  service: climate.set_temperature',
        },
    ],

    /** Compression benchmark samples — realistic code with comments, verbose names */
    COMPRESSION_BM: [
        {
            // JS: verbose names + comments + blank lines
            name: 'HomeAssistant自动化(JS)',
            code: `// Home Assistant Automation — Morning Wake-Up Routine
// This automation turns on the bedroom light and opens the curtains
// when the time reaches 07:00 every morning, but only on weekdays.

// Trigger configuration
const morningTrigger = {
    platform: 'time',
    at: '07:00:00'  // 7 AM every day
};

// Conditions: only run on Monday through Friday
const weekdayCondition = {
    platform: 'template',
    value_template: '{{ now().weekday() < 5 }}'
};

// Actions to execute
const turnOnBedroomLightAction = {
    service: 'light.turn_on',
    data: {
        entity_id: 'light.bedroom_ceiling',
        brightness: 255,
        color_temp: 250
    }
};

const openBedroomCurtainsAction = {
    service: 'cover.open_cover',
    data: {
        entity_id: 'cover.bedroom_curtain'
    }
};

// Execute the automation
automation.trigger(morningTrigger, [weekdayCondition], [turnOnBedroomLightAction, openBedroomCurtainsAction]);`,
        },
        {
            // Python: verbose names + docstrings + blank lines
            name: 'Python天气获取',
            code: `#!/usr/bin/env python3
"""
Weather Data Fetching Service
Fetches current weather information from OpenWeatherMap API
and publishes the data to the Home Assistant MQTT broker.
"""

import json
import time
import logging
from datetime import datetime
from typing import Dict, Optional, Any, List

import requests
from paho.mqtt import client as mqtt_client

# Configure logging for debugging and monitoring
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class WeatherDataService:
    """
    Service class for fetching and publishing weather data.
    Handles API communication, data transformation, and MQTT publishing.
    """

    def __init__(self, api_key: str, latitude: float, longitude: float, mqtt_broker: str, mqtt_port: int):
        """
        Initialize the WeatherDataService with required configuration.

        Args:
            api_key: OpenWeatherMap API key for authentication
            latitude: Geographic latitude coordinate
            longitude: Geographic longitude coordinate
            mqtt_broker: MQTT broker hostname or IP address
            mqtt_port: MQTT broker port number
        """
        self.api_key = api_key
        self.latitude = latitude
        self.longitude = longitude
        self.mqtt_broker = mqtt_broker
        self.mqtt_port = mqtt_port
        self.mqtt_client = None

    def fetch_current_weather(self) -> Optional[Dict[str, Any]]:
        """
        Fetch current weather data from the OpenWeatherMap API.

        Returns:
            Dictionary containing weather data or None if the request fails
        """
        url = f"https://api.openweathermap.org/data/2.5/weather?lat={self.latitude}&lon={self.longitude}&appid={self.api_key}&units=metric"

        try:
            response = requests.get(url, timeout=10)
            response.raise_for_status()
            return response.json()
        except requests.exceptions.RequestException as error:
            logger.error(f"Failed to fetch weather data: {error}")
            return None

    def transform_weather_data(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Transform raw API response into a simplified format.

        Args:
            raw_data: Raw weather data from the API

        Returns:
            Transformed weather data with only relevant fields
        """
        return {
            "temperature": raw_data["main"]["temp"],
            "humidity": raw_data["main"]["humidity"],
            "description": raw_data["weather"][0]["description"],
            "timestamp": datetime.now().isoformat()
        }

    def publish_to_mqtt(self, data: Dict[str, Any]) -> bool:
        """
        Publish transformed weather data to the MQTT broker.

        Args:
            data: Transformed weather data to publish

        Returns:
            True if publishing succeeded, False otherwise
        """
        if not self.mqtt_client:
            logger.error("MQTT client not initialized")
            return False

        try:
            topic = "home/weather/current"
            payload = json.dumps(data)
            result = self.mqtt_client.publish(topic, payload)

            if result.rc == mqtt_client.MQTT_ERR_SUCCESS:
                logger.info(f"Published weather data to {topic}")
                return True
            else:
                logger.error(f"Failed to publish: {result.rc}")
                return False
        except Exception as error:
            logger.error(f"MQTT publish error: {error}")
            return False

    def run(self) -> None:
        """
        Main execution loop: fetch, transform, and publish weather data.
        Runs continuously with a 10-minute interval between updates.
        """
        logger.info("Starting Weather Data Service...")

        while True:
            raw_data = self.fetch_current_weather()

            if raw_data:
                transformed_data = self.transform_weather_data(raw_data)
                self.publish_to_mqtt(transformed_data)
            else:
                logger.warning("Skipping publish due to fetch failure")

            time.sleep(600)  # 10 minutes between updates


if __name__ == "__main__":
    service = WeatherDataService(
        api_key="YOUR_OPENWEATHERMAP_API_KEY",
        latitude=39.9042,
        longitude=116.4074,
        mqtt_broker="localhost",
        mqtt_port=1883
    )
    service.run()`,
        },
        {
            // Short YAML: original sample
            name: '门锁安防(YAML)',
            code: 'alias: Door Lock Security\ntrigger:\n  platform: state\n  entity_id: lock.front_door\naction:\n  service: notify.notify\n  data:\n    message: Front door locked',
        },
    ],

    /** Validation benchmark — code samples + expected validation result */
    VALIDATION_BM: [
        // Valid: has alias, trigger, action with service
        {
            name: '完整TAP',
            code: 'alias: Test Automation\ntrigger:\n  platform: state\n  entity_id: light.living_room\naction:\n  service: light.turn_on',
            expectValid: true,
        },
        // Invalid: missing trigger
        {
            name: '缺少trigger',
            code: 'alias: Test\naction:\n  service: light.turn_on',
            expectValid: false,
        },
        // Invalid: missing action
        {
            name: '缺少action',
            code: 'alias: Test\ntrigger:\n  platform: time',
            expectValid: false,
        },
    ],

    /** Autofix benchmark — code with fixable errors */
    AUTOFIX_BM: [
        {
            name: '缺少service字段',
            code: 'alias: Test\ntrigger:\n  platform: state\n  entity_id: light.test\naction:\n  data:\n    message: hello',
        },
    ],
};
