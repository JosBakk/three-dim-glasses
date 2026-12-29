# Room & Stereo Objects

A static, phone-friendly 3D gallery with two viewing modes:

- **Side-by-side stereo** renders separate left/right images for a landscape phone viewer. Its gravity-referenced pitch makes an upright, horizon-facing phone the stop position; tilting up moves closer, and tilting down zooms out before retreating. Continued forward tilt past the near limit magnifies details. Turning left/right spins the object clockwise/counterclockwise. It has no positional tracking: moving sideways will not create parallax or keep the model anchored in the room.
- **Room-tracked AR** uses WebXR hit testing to place the selected object on a real surface. ARCore tracks the phone's position and orientation, so the object remains fixed while you walk around it.
- The app requests a screen wake lock while either viewing mode is active, and requests it again when you return to the page after switching apps.

The modes cannot be combined by this web app. Side-by-side stereo by itself has no camera-based position tracking, and WebXR room-tracked AR uses the browser's AR camera view rather than a side-by-side headset image. For walking around a fixed object, use **Place in my room (AR)** without the glasses adapter.

## Run it

Serve this folder over HTTPS (or `localhost`) and open it on the phone. For example, from this folder:

```sh
python3 -m http.server 8000
```

`localhost` works only when the server is running on the phone itself; for access from another device, use an HTTPS host. The side-by-side viewer requires a modern browser with WebGL and device-orientation sensors. Room-tracked AR requires a browser/device exposing WebXR `immersive-ar` and hit testing, typically current Chrome on an ARCore-supported Android phone. Browser and device support can vary.

Preventing the display from sleeping uses the browser's Screen Wake Lock API. It requires a visible page in a supported browser and a secure context (HTTPS or localhost). If the browser or device does not allow wake locks, adjust the phone's screen timeout setting while using the gallery.

## Using the viewer

1. On the start screen, choose an object and use **Swap eyes** if the image depth looks inverted.
2. Rotate the phone to landscape, open **Open stereo viewer**, and insert it into the adapter. Hold the phone upright and face the horizon to stop movement. Tilt up to move closer; keep tilting past the near limit to magnify details. Tilt down to zoom out and retreat. Turn left/right to spin the object clockwise/counterclockwise. The stereo view has no on-screen controls; use the phone's Back button (or Escape on a keyboard) to return to the start screen.
3. Use **Place in my room (AR)** instead when you need the object anchored in the room and want to walk around it. Scan the floor, aim the ring, and tap **Place here**.

The built-in gallery objects are generated in the browser. Additional models use GLB files in `models/`, listed in [`models/models.json`](./models/models.json). Add a GLB there with a unique `id`, display `name`, and filename in the `file` field; the app normalizes its size and places it on the gallery floor. Models are loaded from your own site, while Three.js and its GLB loader are loaded from jsDelivr.
