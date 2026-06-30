import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_DURATION = 300  # Cache for 5 minutes
cache = {
    "data": None,
    "expiry": 0
}

def clean_text(html_content):
    """Extracts clean text from HTML for tweeting."""
    if not html_content:
        return ""
    soup = BeautifulSoup(html_content, 'html.parser')
    # Replace links with text + URL if they are external, or just text
    for a in soup.find_all('a'):
        href = a.get('href', '')
        if href.startswith('http'):
            # If it's a documentation link, we can keep the text
            a.replace_with(f"{a.get_text()} ({href})")
        else:
            a.replace_with(a.get_text())
    
    text = soup.get_text()
    # Replace multiple spaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_xml_feed(xml_content):
    """Parses the Atom XML feed and extracts individual release notes."""
    # Register namespaces
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    
    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as e:
        print(f"XML Parsing Error: {e}")
        return []

    entries_data = []
    
    # Process each entry (which represents a specific date)
    for entry in root.findall('atom:entry', namespaces):
        title_el = entry.find('atom:title', namespaces)
        updated_el = entry.find('atom:updated', namespaces)
        id_el = entry.find('atom:id', namespaces)
        link_el = entry.find('atom:link[@rel="alternate"]', namespaces)
        if link_el is None:
            link_el = entry.find('atom:link', namespaces)
            
        content_el = entry.find('atom:content', namespaces)
        
        date_str = title_el.text if title_el is not None else "Unknown Date"
        updated_val = updated_el.text if updated_el is not None else ""
        entry_id = id_el.text if id_el is not None else ""
        link_url = link_el.get('href') if link_el is not None else ""
        
        content_html = content_el.text if content_el is not None else ""
        
        if not content_html:
            continue
            
        # Parse the HTML content to split into individual updates by <h3>
        soup = BeautifulSoup(content_html, 'html.parser')
        
        current_type = "Update"
        current_html_parts = []
        update_index = 0
        
        def add_update(u_type, u_html_parts, idx):
            if not u_html_parts:
                return
            # Reconstruct the HTML
            u_html = "".join(str(c) for c in u_html_parts).strip()
            if not u_html:
                return
                
            # Clean text for Twitter
            u_text = clean_text(u_html)
            
            # Generate a unique ID
            u_id = f"{entry_id}_{idx}"
            
            entries_data.append({
                "id": u_id,
                "date": date_str,
                "updated": updated_val,
                "type": u_type,
                "content": u_html,
                "text_content": u_text,
                "link": link_url
            })

        for child in soup.children:
            if child.name == 'h3':
                # Save previous update if any
                if current_html_parts:
                    add_update(current_type, current_html_parts, update_index)
                    update_index += 1
                    current_html_parts = []
                current_type = child.get_text().strip()
            else:
                current_html_parts.append(child)
                
        # Add the last update
        if current_html_parts:
            add_update(current_type, current_html_parts, update_index)
            
    return entries_data

def fetch_and_parse_notes():
    """Fetches the XML feed from Google Cloud and parses it."""
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req) as response:
            xml_content = response.read()
        return parse_xml_feed(xml_content)
    except Exception as e:
        print(f"Error fetching feed: {e}")
        return []

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    global cache
    now = time.time()
    
    if force_refresh or not cache['data'] or now > cache['expiry']:
        data = fetch_and_parse_notes()
        if data:  # Only update cache if we successfully retrieved data
            cache['data'] = data
            cache['expiry'] = now + CACHE_DURATION
        elif cache['data']:
            # Fallback to expired cache if fetch failed
            data = cache['data']
        else:
            return jsonify({"error": "Failed to fetch release notes"}), 500
            
    return jsonify(cache['data'])

if __name__ == '__main__':
    app.run(debug=True, port=5000)
