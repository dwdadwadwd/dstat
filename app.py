import requests
from flask import Flask, jsonify, render_template, request
import time
from collections import defaultdict

app = Flask(__name__)

# Netdata Configuration
NETDATA_URL = "http://143.244.35.118:19999/api/v1/data"
CHART_NAME = "system.net"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/l4/<server_id>')
def server_dashboard_l4(server_id):
    return render_template('index.html')

@app.route('/l7/<server_id>')
def server_dashboard_l7(server_id):
    return render_template('index.html')

# Remote URL for Vydano (Node 3 / L7) - DEPRECATED/UNUSED for local tracking
# VYDANO_BASE_URL = "https://literate-happiness-5gpqjwgrqvqwhp4gr-5000.app.github.dev"

# In-memory storage for request counts
# Key: timestamp (int seconds), Value: count
request_counts = defaultdict(int)

@app.route('/hit')
def hit_tracker():
    # Only record requests to this specific endpoint
    ts = int(time.time())
    request_counts[ts] += 1
    return "OK", 200


@app.route('/api/traffic')
def get_traffic():
    host = request.args.get('host', '143.244.35.118')
    
    if host == 'VYDANO':
        # For Vydano L7, we only track "requests" as packets. 
        # Bandwidth is not easily tracked in middleware without WSGI wrapping, 
        # so we return 0 for bandwidth to keep it simple as requested (only requests chart).
        try:
            now = int(time.time())
            timestamps = []
            received = []
            
            # Generate last 60 seconds
            for i in range(59, -1, -1):
                ts = now - i
                timestamps.append(ts)
                received.append(0) # No bandwidth tracking
                
            return jsonify({'timestamps': timestamps, 'received': received})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    try:
        # Incoming traffic: chart=system.net, dimensions=received
        url = f"http://{host}:19999/api/v1/data?chart=system.net&dimensions=received&after=-60&points=60&group=average&format=json&options=seconds"
        response = requests.get(url, timeout=5)
        response.raise_for_status()
        data = response.json()
        
        timestamps = [point[0] for point in data['data']]
        received = [point[1] for point in data['data']]
        
        return jsonify({'timestamps': timestamps, 'received': received})
    except Exception as e:
        print(f"Error fetching traffic from {host}: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/packets')
def get_packets():
    host = request.args.get('host', '143.244.35.118')
    
    if host == 'VYDANO':
        try:
            # Return local request counts
            now = int(time.time())
            timestamps = []
            received = []
            
            # Clean up old keys (older than 60s) to prevent memory leak
            to_remove = [k for k in request_counts.keys() if k < now - 120]
            for k in to_remove:
                del request_counts[k]

            # Generate last 60 seconds data
            for i in range(59, -1, -1):
                ts = now - i
                timestamps.append(ts)
                val = request_counts[ts]
                received.append(val)
            
            response = jsonify({'timestamps': timestamps, 'received': received})
            response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
            return response
        except Exception as e:
            print(f"Error fetching packets for Vydano: {e}")
            return jsonify({'error': str(e)}), 500

    try:
        # Incoming packets: using ipv4.packets
        url = f"http://{host}:19999/api/v1/data?chart=ipv4.packets&dimensions=received&after=-60&points=60&group=average&format=json&options=seconds"
        response = requests.get(url, timeout=5)
        response.raise_for_status()
        data = response.json()
        
        timestamps = [point[0] for point in data['data']]
        received = [point[1] for point in data['data']]
        
        return jsonify({'timestamps': timestamps, 'received': received})
    except Exception as e:
        print(f"Error fetching packets from {host}: {e}")
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)