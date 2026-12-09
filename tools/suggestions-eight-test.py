from pathlib import Path
s=Path('app/Vigia/Suggestions.cs').read_text(encoding='utf-8-sig')
for name in ['DeviceErrorsFor','StandardDriversFor','GpuAgeFor','WifiSavingFor','BatteryWearFor','ServicesFor','CommitFor','BluetoothFor']:
    assert name in s, f'Missing tested detection: {name}'
assert 'lo más probable es el cable' not in s
print('OK eight detection wiring contract')
