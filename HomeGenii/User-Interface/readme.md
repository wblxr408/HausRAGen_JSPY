# 🏠 HomeGenii - User Interface

**Smart Home Automation Assistant powered by Retrieval-Augmented Generation (RAG)**

A sophisticated web application that generates TAP (Trigger-Action Programming) code for smart home automation using natural language processing and RAG technology.

---

## 🎯 Overview

HomeGenii is a frontend interface that allows users to:

- Describe smart home automation needs in natural language
- Visualize floor plans with device locations
- Generate optimized TAP automation code automatically
- Review and approve automation rules before deployment
- Contribute validated automations to the expert knowledge base

<p align="center">
<a href=""><img src="../figures/UI.png" width="800px"></a>
</p>

---

## 🌐 Access the Application

**Live Demo:** [http://8.210.11.17:3000/](http://8.210.11.17:3000/)

> **Note:** This is a demonstration deployment. 

---

## ✨ Key Features

### 🗺️ **Visual Floor Plan Management**

- Upload SVG floor plans
- Interactive device markers on the map
- Toggle between map view and list view
- Real-time device positioning

### 📱 **Device Integration**

- JSON-based device mapping
- Support for multiple device types (lights, sensors, cameras, etc.)
- Room-based organization
- Device capability validation

### 🤖 **AI-Powered TAP Generation**

- Natural language input processing
- Three-level automation breakdown:
  - **High-level intent** (user goal)
  - **Medium-level plan** (execution strategy)
  - **Low-level implementation** (TAP code)
- Real-time processing feedback
- Streaming response display

### 📚 **Expert CodeBase Management**

Only approved enhanced TAPs are allowed to add to knowledge base

### 📊 **Usage Analytics**

- Token consumption tracking
- Cost monitoring
- Device count statistics
- Connection status indicator

---

## 🚀 Getting Started

### Step 1: Upload Floor Plan

1. Click **"Upload Floor Plan (SVG only)"**
2. Select your `.svg` file
3. Wait for upload confirmation
4. View the floor plan in the preview area

### Step 2: Add Device Mapping

1. After floor plan upload, click **"Upload Device Mapping (JSON only)"**
2. Select your `.json` file with device configurations
3. Devices will appear as markers on the floor plan

### Step 3: Create Automation

1. Type your automation request in natural language
2. Example: *"Turn on living room lights when motion is detected after 6 PM"*
3. Press Enter or click the send button
4. Watch the AI process your request in real-time

### Step 4: Review & Deploy

1. Review the generated automation plan
2. Check the TAP code implementation
3. Choose an action:
   - **Looks Good!** - Deploy the automation
   - **Make a Change** - Request modifications
   - **Cancel** - Discard the automation

---

## 🏠 Real-World Deployment with Home Assistant

> **Note:** This frontend demo showcases HomeGenii's core functionality using static file uploads. In actual production experiments, the system directly integrates with Home Assistant to fetch device information and deploy automation code automatically.

### How It Works in Production

#### 1️⃣ **Fetching Device Information from Home Assistant**

Instead of manually uploading device mapping JSON files, the production system retrieves device information directly via Home Assistant's REST API.

**Getting a Long-Lived Access Token:**

1. Log into Home Assistant web interface
2. Click on your profile (bottom left)
3. Scroll down to "Long-Lived Access Tokens"
4. Click "Create Token"
5. Copy and save the token securely

**API Endpoint Reference:**

- Get all entities: `GET /api/states`
- Get specific entity: `GET /api/states/<entity_id>`
- Documentation: https://developers.home-assistant.io/docs/api/rest/

---

#### 2️⃣ **Deploying Automation Code to Home Assistant**

**Using REST API Service Calls**

You can create automations programmatically without file access:

```python
def create_automation_via_api(automation_config):
    """
    Create automation using Home Assistant REST API
    """
    headers = {
        "Authorization": f"Bearer {ACCESS_TOKEN}",
        "Content-Type": "application/json"
    }
    
    # Call the automation.create service
    payload = {
        "alias": automation_config['alias'],
        "trigger": automation_config['trigger'],
        "condition": automation_config.get('condition', []),
        "action": automation_config['action'],
        "mode": automation_config.get('mode', 'single')
    }
    
    response = requests.post(
        f"{HA_URL}/api/services/automation/reload",
        headers=headers,
        json=payload
    )
    
    return response.status_code == 200
```

---

## 📄 License

This project is part of the HomeGenii smart home automation system.
