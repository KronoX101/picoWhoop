"""
ActivityBand Pico W firmware
----------------------------
- Reads ADXL335 on GP26/27/28 at 10 Hz
- Streams raw samples over WebSocket to ActivityBand server
- Lets the backend calculate variance + activity level
"""

import network
import time
import json
import math
from machine import Pin, ADC
import usocket as socket
import ubinascii
import urandom
import ustruct as struct

USE_TLS = False  # keep this here

try:
    import ussl
except ImportError:
    ussl = None
    if USE_TLS:
        raise RuntimeError("TLS requested but ussl module is unavailable on this firmware build")

# ========= USER CONFIG =========
WIFI_SSID = "4D"
WIFI_PASSWORD = "0958220196"
SERVER_HOST = "192.168.0.15"    # ActivityBand host / LAN IP
SERVER_PORT = 3001               # WebSocket port defined in server.js
USE_TLS = False                  # Set True if you terminate TLS in front of ActivityBand
DEVICE_ID = "PICO-ADXL335-01"
DEVICE_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MywidXNlcm5hbWUiOiJiYXQiLCJpYXQiOjE3NjQwODg1NTcsImV4cCI6MTc2NDE3NDk1N30.tEwPX5sNUSbLPy200xwtFro_JmW8xBhvbaXs5VPgA6E"     # Token issued by /api/auth/login for the device's owner
SAMPLE_INTERVAL_S = 0.1          # 10 Hz
CALIBRATION_SAMPLES = 256
ADC_VREF = 3.3
ADXL_SENSITIVITY_V_PER_G = 0.3   # Adjust after real calibration
# =================================

ADC_RESOLUTION = 65535

adc_x = ADC(Pin(26))
adc_y = ADC(Pin(27))
adc_z = ADC(Pin(28))
axis_midpoint = {"x": 1.65, "y": 1.65, "z": 1.65}  # overwritten by calibrate()

def connect_wifi(timeout=20):
    wlan = network.WLAN(network.STA_IF)
    if not wlan.active():
        wlan.active(True)
    if wlan.isconnected():
        return
    wlan.connect(WIFI_SSID, WIFI_PASSWORD)
    start = time.time()
    while not wlan.isconnected():
        if time.time() - start > timeout:
            raise RuntimeError("Wi-Fi connection timed out")
        time.sleep(0.4)
    print("Wi-Fi connected:", wlan.ifconfig())

def adc_to_volts(adc):
    return (adc.read_u16() / ADC_RESOLUTION) * ADC_VREF

def calibrate():
    print("Calibrating... keep the board still.")
    sums = {"x": 0.0, "y": 0.0, "z": 0.0}
    for _ in range(CALIBRATION_SAMPLES):
        sums["x"] += adc_to_volts(adc_x)
        sums["y"] += adc_to_volts(adc_y)
        sums["z"] += adc_to_volts(adc_z)
        time.sleep(0.01)
    for axis in sums:
        axis_midpoint[axis] = sums[axis] / CALIBRATION_SAMPLES
    print("Axis midpoints (V):", axis_midpoint)

def read_sample_g():
    volts = {
        "x": adc_to_volts(adc_x),
        "y": adc_to_volts(adc_y),
        "z": adc_to_volts(adc_z)
    }
    return {
        axis: (volts[axis] - axis_midpoint[axis]) / ADXL_SENSITIVITY_V_PER_G
        for axis in volts
    }

def random_bytes(length):
    return bytes(urandom.getrandbits(8) for _ in range(length))

class WebSocketClient:
    def __init__(self, host, port, path="/ws", use_tls=False, timeout=5):
        self.host = host
        self.port = port
        self.path = path
        self.use_tls = use_tls
        self.timeout = timeout
        self.sock = None

    def connect(self):
        addr_info = socket.getaddrinfo(self.host, self.port)[0][-1]
        base_sock = socket.socket()
        base_sock.settimeout(self.timeout)
        base_sock.connect(addr_info)
        if self.use_tls:
            base_sock = ussl.wrap_socket(base_sock, server_hostname=self.host)
        self.sock = base_sock
        self._handshake()

    def _handshake(self):
        key = ubinascii.b2a_base64(random_bytes(16)).strip().decode()
        headers = (
            "GET {path} HTTP/1.1\r\n"
            "Host: {host}:{port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        ).format(path=self.path, host=self.host, port=self.port, key=key)
        self.sock.send(headers.encode())
        response = self.sock.recv(1024)
        if b" 101 " not in response:
            raise RuntimeError("WebSocket handshake failed: %r" % response)

    def close(self):
        if self.sock:
            try:
                self.sock.close()
            except OSError:
                pass
            self.sock = None

    def _send_frame(self, opcode, payload=b""):
        if not self.sock:
            raise RuntimeError("Socket not connected")
        fin_opcode = 0x80 | opcode
        length = len(payload)
        mask_bit = 0x80
        header = bytearray([fin_opcode])
        if length < 126:
            header.append(mask_bit | length)
        elif length < 65536:
            header.append(mask_bit | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(mask_bit | 127)
            header.extend(struct.pack("!Q", length))
        mask = random_bytes(4)
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.send(header + masked)

    def send_json(self, obj):
        payload = json.dumps(obj).encode()
        self._send_frame(0x1, payload)

    def drain(self):
        if not self.sock:
            return
        self.sock.settimeout(0)
        try:
            while True:
                header = self.sock.recv(2)
                if not header or len(header) < 2:
                    break
                length = header[1] & 0x7F
                if length == 126:
                    length = struct.unpack("!H", self._recv_exact(2))[0]
                elif length == 127:
                    length = struct.unpack("!Q", self._recv_exact(8))[0]
                payload = self._recv_exact(length)
                # ignore content (acks, broadcasts) but print for debugging
                try:
                    print("WS RX:", payload.decode())
                except UnicodeError:
                    pass
        except OSError:
            pass
        finally:
            self.sock.settimeout(self.timeout)

    def _recv_exact(self, length):
        data = b""
        while len(data) < length:
            chunk = self.sock.recv(length - len(data))
            if not chunk:
                raise RuntimeError("Socket closed while reading frame")
            data += chunk
        return data

class ActivityBandDevice:
    def __init__(self):
        self.ws = None

    def ensure_connection(self):
        if self.ws:
            return
        client = WebSocketClient(SERVER_HOST, SERVER_PORT, "/ws", USE_TLS)
        client.connect()
        client.send_json({
            "type": "identify",
            "clientType": "device",
            "deviceId": DEVICE_ID,
            "token": DEVICE_JWT
        })
        client.drain()  # read identify ack
        self.ws = client
        print("WebSocket connected & identified")

    def send_sample(self, sample):
        if not self.ws:
            raise RuntimeError("WebSocket not ready")
        payload = {
            "type": "sensor_sample",
            "deviceId": DEVICE_ID,
            "x": round(sample["x"], 4),
            "y": round(sample["y"], 4),
            "z": round(sample["z"], 4)
        }
        self.ws.send_json(payload)
        self.ws.drain()

    def reset(self):
        if self.ws:
            self.ws.close()
        self.ws = None

def main():
    connect_wifi()
    calibrate()
    device = ActivityBandDevice()

    while True:
        try:
            device.ensure_connection()
            sample = read_sample_g()
            device.send_sample(sample)
            time.sleep(SAMPLE_INTERVAL_S)
        except Exception as exc:
            print("Loop error:", exc)
            device.reset()
            time.sleep(3)

try:
    main()
except KeyboardInterrupt:
    print("Stopped")
