# IFTTT Applet Crawler

This repository contains the code used to collect IFTTT applet data for research purposes.

## Dataset Information

Our study analyzed a dataset of **1,557 real-world IFTTT applets** created by users, including **37 applets with filter code**. 

### Privacy Notice

Due to privacy requirements and ethical considerations, we **cannot publicly release the collected dataset**. The applets contain user-created rules and configurations that may include sensitive information. However, we provide the crawler code as a reference for researchers who wish to collect similar data for their own studies.

## Repository Contents

- `ifttt_crawler.py`: Python script for collecting IFTTT applet information via the IFTTT  API

## Requirements
```
requests
```

Install dependencies:
```bash
pip install requests
```

## Usage

### 1. Prepare Input Data

Create a CSV file containing applet IDs with the following format:
```csv
id
applet_id_1
applet_id_2
applet_id_3
```

### 2. Run the Crawler
```bash
python ifttt_crawler.py
```

### 3. Configuration

Modify the file paths in the script as needed:

- `input_csv`: Path to your input CSV file containing applet IDs
- `output_csv`: Path for the output CSV file
- `output_file`: Path for the raw applet details text file

## Dataset Statistics

Our collected dataset includes:

| Metric                   | Count |
| ------------------------ | ----- |
| Total Applets            | 1,557 |
| Applets with Filter Code | 37    |
| Filter Code Percentage   | 2.4%  |

---

**Note**: This repository contains only the data collection code. The actual dataset is not included due to privacy constraints. Researchers interested in similar data should use this code as a reference to collect their own dataset following appropriate ethical guidelines.