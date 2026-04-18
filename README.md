# Code Presentation Viewer

Code Presentation Viewer is a small Flask app for presenting source code like a slide deck.

It loads files from a target folder, reads a `script.txt` file to define presentation steps, and gives you:

- a main viewer for stepping through highlighted code ranges
- a presenter remote page for notes and progress control
- shared step sync between the viewer and remote
- light and dark theme support

This is useful for demos, lessons, walkthroughs, and code review presentations where you want to guide people through specific lines in a repeatable order.

## Screenshots

Main viewer:

![Main viewer](docs/images/main-viewer.png)

Presenter remote:

![Presenter remote](docs/images/presenter-remote.png)

## How It Works

The app reads top-level source files from `demo_project/` by default and parses `demo_project/script.txt`.

Each script line points to:

- a filename
- a single line or line range
- an optional presenter note after `#`

Example:

```txt
demo_calc.py 4 11 # Explain the summary function
DemoCalc.java 20 28 # Show the Java version
```

The main page highlights the current step in the code editor.  
The remote page shows the presenter note and lets you move between steps.

## Run

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the Flask app:

```bash
python app.py
```

By default, the app runs at:

```txt
http://127.0.0.1:5000
```

Pages:

- Main viewer: `http://127.0.0.1:5000/`
- Presenter remote: `http://127.0.0.1:5000/remote`


## Customizing the Presentation

1. Put your source files in the configured target folder.
2. Update `demo_project/script.txt` with the order you want to present.
3. Reload the script from the UI or restart the app.

The current default target folder is set in `app.py`:

```python
TARGET_FOLDER = (BASE_DIR / "demo_project").resolve()
```

## Notes

- The file picker currently reads top-level files in the target folder.
- `script.txt` entries that reference missing files or invalid line numbers are skipped and shown as warnings.
- The app is read-only and intended for presentation, not editing.
