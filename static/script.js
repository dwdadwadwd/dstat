let chart;

// Colors
const TRAFFIC_COLOR = '#38bdf8';
const PACKET_COLOR = '#8b5cf6';

// Server Configuration
const SERVER_MAP = {
    'BLDATA': { ip: '143.244.35.118', ports: '22, 53', name: 'BLDATA', type: 'l4' },
    'NODE2': { ip: '161.123.220.216', ports: '22, 53', name: 'Node 2', type: 'l4' },
    'NODE3': { ip: '91.232.105.138', ports: '22, 53', name: 'Node 3', type: 'l4' },
    'VYDANO': { ip: 'VYDANO', ports: '80, 443', name: 'Vydano', type: 'l7' }
};

let currentServer = SERVER_MAP['BLDATA']; // Default fallback

// Check URL on load
window.addEventListener('load', () => {
    const path = window.location.pathname;

    if (path.startsWith('/l4/') || path.startsWith('/l7/')) {
        const serverKey = path.split('/')[2];
        if (SERVER_MAP[serverKey]) {
            currentServer = SERVER_MAP[serverKey];

            // Show Dashboard
            document.getElementById('selector-view').style.display = 'none';
            document.getElementById('dashboard-view').style.display = 'block';

            // Update UI Info
            document.getElementById('ip-text').innerText = currentServer.ip;
            document.querySelector('.copy-btn').setAttribute('onclick', `copyToClipboard('${currentServer.ip}')`);

            // Note: The HTML might need dynamic updating for Ports if they differ,
            // but for now both are 22, 53.

            // Ensure chart starts updating
            if (!chart) {
                updateData();
            }
        }
    } else {
        document.getElementById('selector-view').style.display = 'block';
        document.getElementById('dashboard-view').style.display = 'none';
    }
});

function selectServer(name, ip) {
    // Legacy function, might not be needed if using <a href> or window.location
    // But keeping for reference if we go back to SPA style without reload
    window.location.href = `/l4/${name}`;
}

function showSelector() {
    window.location.href = '/';
}

// ... existing code ...


// Ensure font is loaded for watermark
const fontLink = document.createElement('link');
fontLink.href = 'https://fonts.googleapis.com/css2?family=Bungee&display=swap';
fontLink.rel = 'stylesheet';
document.head.appendChild(fontLink);

function createChart(data) {
    const chartContainer = document.getElementById('chart-container');
    chartContainer.innerHTML = '';

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Create a wrapper div for the chart and watermark
    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    wrapper.style.width = '100%';
    wrapper.style.height = '100%';

    const watermark = document.createElement('div');
    watermark.textContent = 'vydano.com'; // Custom watermark as requested
    watermark.style.position = 'absolute';
    watermark.style.top = '50%';
    watermark.style.left = '50%';
    watermark.style.transform = 'translate(-50%, -50%)';
    watermark.style.fontSize = '48px';
    watermark.style.fontFamily = 'Bungee, cursive, Arial, sans-serif';
    watermark.style.fontWeight = '400';
    watermark.style.color = 'rgba(255, 255, 255, 0.1)';
    watermark.style.pointerEvents = 'none';
    watermark.style.zIndex = '1';

    // Ensure font applies if loaded late
    if (document.fonts) {
        document.fonts.load('400 48px Bungee').then(() => {
            watermark.style.fontFamily = 'Bungee, cursive, Arial, sans-serif';
        });
    }

    wrapper.appendChild(canvas);
    wrapper.appendChild(watermark);
    chartContainer.appendChild(wrapper);

    wrapper.appendChild(canvas);
    wrapper.appendChild(watermark);
    chartContainer.appendChild(wrapper);

    // Gradients
    let trafficGradient = null;
    if (currentServer.type === 'l4') {
        trafficGradient = ctx.createLinearGradient(0, 0, 0, 400);
        trafficGradient.addColorStop(0, 'rgba(56, 189, 248, 0.4)');
        trafficGradient.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
    }

    const packetsGradient = ctx.createLinearGradient(0, 0, 0, 400);
    packetsGradient.addColorStop(0, 'rgba(139, 92, 246, 0.4)');
    packetsGradient.addColorStop(1, 'rgba(139, 92, 246, 0.0)');

    let datasets = [];

    if (currentServer.type === 'l4') {
        datasets.push({
            label: "Bandwidth",
            fill: true,
            borderColor: TRAFFIC_COLOR,
            tension: 0.4,
            backgroundColor: trafficGradient,
            borderWidth: 2,
            pointRadius: 0,
            data: data.bandwidth
        });
        datasets.push({
            label: "Packets",
            fill: true,
            borderColor: PACKET_COLOR,
            tension: 0.4,
            backgroundColor: packetsGradient,
            borderWidth: 2,
            pointRadius: 0,
            data: data.packets
        });
    } else {
        // L7 - Only Requests (mapped to packets data)
        datasets.push({
            label: "Requests",
            fill: true,
            borderColor: PACKET_COLOR,
            tension: 0.4,
            backgroundColor: packetsGradient,
            borderWidth: 2,
            pointRadius: 0,
            data: data.packets
        });
    }

    // Dynamic Max Calculation
    let maxValue = 0;
    if (currentServer.type === 'l4') {
        maxValue = Math.max(
            Math.max(...data.bandwidth, 0),
            Math.max(...data.packets, 0)
        );
    } else {
        maxValue = Math.max(...data.packets, 0);
    }

    let scaleFactor;
    if (maxValue < 0.001) scaleFactor = 2;
    else if (maxValue < 0.01) scaleFactor = 1.8;
    else if (maxValue < 0.1) scaleFactor = 1.5;
    else scaleFactor = 1.3;

    const dynamicMax = Math.max(maxValue * scaleFactor, 0.0001);

    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: Array(data.packets.length).fill(''), // Use packets length as base
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            elements: { point: { radius: 0 } },
            interaction: { intersect: false, mode: 'index' },
            animation: {
                duration: 1000,
                easing: 'linear'
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    intersect: false,
                    callbacks: {
                        label: function (context) {
                            if (currentServer.type === 'l4') {
                                const val = context.dataset.label === "Bandwidth"
                                    ? formatBps(context.parsed.y)
                                    : formatPps(context.parsed.y);
                                return `${context.dataset.label}: ${val.value} ${val.unit}`;
                            } else {
                                // L7
                                const val = formatRps(context.parsed.y);
                                return `Requests: ${val.value} ${val.unit}`;
                            }
                        }
                    },
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderWidth: 1,
                    borderRadius: 8,
                    position: 'nearest'
                }
            },
            scales: {
                x: { display: false },
                y: {
                    beginAtZero: true,
                    min: 0,
                    max: dynamicMax,
                    ticks: {
                        maxTicksLimit: 6,
                        color: '#94a3b8',
                        callback: value => {
                            if (currentServer.type === 'l4') {
                                const val = formatBps(value);
                                return `${val.value} ${val.unit}`;
                            } else {
                                const val = formatRps(value);
                                return `${val.value} ${val.unit}`;
                            }
                        }
                    },
                    grid: { display: false }
                }
            }
        }
    });
}

async function updateData() {
    try {
        const [trafficRes, packetsRes] = await Promise.all([
            fetch(`/api/traffic?host=${currentServer.ip}`),
            fetch(`/api/packets?host=${currentServer.ip}`)
        ]);

        const trafficData = await trafficRes.json();
        const packetsData = await packetsRes.json();

        let bandwidthArr = [];
        let packetsArr = [];

        // Convert Netdata bits->Gbps
        if (trafficData.received) {
            // Traffic is in bits or kilobits? 
            // Previous code assumed Netdata system.net is kilobits by standard, or raw.
            // If raw is Kbps, / 1M = Gbps.
            // Let's assume standard Netdata: usually kilobits/s.
            bandwidthArr = trafficData.received.map(v => Math.abs(v) / 1000000);
        }

        // Convert Netdata packets->MPPS
        if (packetsData.received) {
            packetsArr = packetsData.received.map(v => Math.abs(v) / 1000000);
        }

        if (!chart) {
            createChart({ bandwidth: bandwidthArr, packets: packetsArr });
        } else {
            const packets = packetsArr[packetsArr.length - 1] || 0;

            if (currentServer.type === 'l4') {
                const bandwidth = bandwidthArr[bandwidthArr.length - 1] || 0;
                chart.data.datasets[0].data.shift();
                chart.data.datasets[0].data.push(bandwidth);
                chart.data.datasets[1].data.shift();
                chart.data.datasets[1].data.push(packets);
            } else {
                // L7 only has one dataset (Requests)
                chart.data.datasets[0].data.shift();
                chart.data.datasets[0].data.push(packets);
            }

            // Dynamic Max
            let maxValue = 0;
            if (currentServer.type === 'l4') {
                const maxBandwidth = Math.max(...chart.data.datasets[0].data, 0);
                const maxPackets = Math.max(...chart.data.datasets[1].data, 0);
                maxValue = Math.max(maxBandwidth, maxPackets);
            } else {
                maxValue = Math.max(...chart.data.datasets[0].data, 0);
            }

            let scaleFactor;
            if (maxValue < 0.001) scaleFactor = 2;
            else if (maxValue < 0.01) scaleFactor = 1.8;
            else if (maxValue < 0.1) scaleFactor = 1.5;
            else scaleFactor = 1.3;

            chart.options.scales.y.max = Math.max(maxValue * scaleFactor, 0.0001);

            // Allow animation
            chart.update();
        }

        // Update Stats
        if (currentServer.type === 'l4') {
            // Show Traffic Stats
            document.querySelector('.stat-item:nth-child(1)').style.display = 'block';
            document.querySelector('.stat-item:nth-child(2) .stat-label').textContent = 'Packet Rate';

            if (bandwidthArr.length > 0) {
                const currBw = bandwidthArr[bandwidthArr.length - 1];
                const peakBw = Math.max(...bandwidthArr); // Visible window peak
                const bVal = formatBps(currBw);
                const bPeak = formatBps(peakBw);
                document.getElementById('currentRate').innerText = `${bVal.value} ${bVal.unit}`;
                document.getElementById('peakRate').innerText = `${bPeak.value} ${bPeak.unit}`;
            }

            if (packetsArr.length > 0) {
                const currPps = packetsArr[packetsArr.length - 1];
                const peakPps = Math.max(...packetsArr);
                const pVal = formatPps(currPps);
                const pPeak = formatPps(peakPps);
                document.getElementById('currentPPS').innerText = `${pVal.value} ${pVal.unit}`;
                document.getElementById('peakPPS').innerText = `${pPeak.value} ${pPeak.unit}`;
            }
        } else {
            // L7 Mode
            // Hide Traffic Stats
            document.querySelector('.stat-item:nth-child(1)').style.display = 'none';
            // Rename Packet Rate to Request Rate
            document.querySelector('.stat-item:nth-child(2) .stat-label').textContent = 'Request Rate';

            if (packetsArr.length > 0) {
                const currRps = packetsArr[packetsArr.length - 1];
                const peakRps = Math.max(...packetsArr);

                // Using formatRps (which is just formatPps with different units)
                const rVal = formatRps(currRps);
                const rPeak = formatRps(peakRps);

                document.getElementById('currentPPS').innerText = `${rVal.value} ${rVal.unit}`;
                document.getElementById('peakPPS').innerText = `${rPeak.value} ${rPeak.unit}`;
            }
        }

        // ... inside updateData
    } catch (e) {
        console.error("Fetch failed:", e);
        // If fetch fails, we still want a chart to verify UI
        if (!chart) {
            const zeros = Array(60).fill(0);
            createChart({ bandwidth: zeros, packets: zeros });
        }
    }
}

function formatBps(value) {
    // Value is in Gb/s
    return value >= 1000 ? { value: (value / 1000).toFixed(2), unit: 'Tb/s' } :
        value >= 1 ? { value: value.toFixed(2), unit: 'Gb/s' } :
            value >= 0.001 ? { value: (value * 1000).toFixed(2), unit: 'Mb/s' } :
                { value: (value * 1000000).toFixed(2), unit: 'Kb/s' };
}

function formatPps(value) {
    // Value is in MPPS
    return value >= 1000 ? { value: (value / 1000).toFixed(2), unit: 'BPPS' } :
        value >= 1 ? { value: value.toFixed(2), unit: 'MPPS' } :
            value >= 0.001 ? { value: (value * 1000).toFixed(2), unit: 'kPPS' } :
                { value: (value * 1000000).toFixed(2), unit: 'PPS' };
}

function formatRps(value) {
    // Value coming in is assumed same scale as PPS (MPPS equivalent? No wait)
    // In updateData: packetsArr = packetsData.received.map(v => Math.abs(v) / 1000000);
    // So value passed here is in Millions.

    return value >= 1 ? { value: value.toFixed(2), unit: 'M/s' } :
        value >= 0.001 ? { value: (value * 1000).toFixed(2), unit: 'K/s' } :
            { value: (value * 1000000).toFixed(2), unit: 'Req/s' };
}

// Copy functionality
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        const el = document.getElementById('server-ip');
        el.classList.add('copied');

        // Reset after 2 seconds
        setTimeout(() => {
            el.classList.remove('copied');
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy text: ', err);
    });
}

setInterval(updateData, 1000);
updateData();
