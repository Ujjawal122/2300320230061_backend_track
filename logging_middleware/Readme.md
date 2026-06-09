# Vehicle Maintenance System

## Logging Information

All application logs are stored inside the **`vehicle_maintence`** folder.

### Log Location

```bash
vehicle_maintence/
├── logs/
│   ├── app.log
│   ├── error.log
│   └── combined.log
```

### Log Types

* **app.log** – General application events and activities.
* **error.log** – Error messages and exception details.
* **combined.log** – Consolidated log file containing all application logs.

### Viewing Logs

To monitor logs in real time:

```bash
# Linux / macOS
tail -f vehicle_maintence/logs/combined.log

# Windows PowerShell
Get-Content vehicle_maintence\logs\combined.log -Wait
```

### Notes

* Ensure the `vehicle_maintence/logs` directory exists before starting the application.
* Log files are automatically generated when the server starts.
* Logging helps with debugging, monitoring vehicle operations, and tracking system errors.
