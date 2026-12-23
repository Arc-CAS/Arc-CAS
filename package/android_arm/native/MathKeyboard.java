package online.cyandust.cas;

import android.content.Context;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.*;
import org.json.JSONObject;

/** Native text input endpoint. No HTML input is scrolled into view. */
final class MathKeyboard {
    interface Sink { void evaluate(String script); }
    private final InputMethodManager manager;
    private final Sink sink;
    private final View host;
    private boolean enabled = true;
    private boolean requested;
    private int generation;
    private final Runnable show;

    MathKeyboard(View host, Sink sink) {
        this.sink = sink;
        this.host = host;
        manager = (InputMethodManager) host.getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
        show = () -> {
            if (!active()) return;
            host.requestFocus();
            manager.restartInput(host);
            manager.showSoftInput(host, InputMethodManager.SHOW_IMPLICIT);
        };
    }

    void configure(boolean value) {
        enabled = value;
        if (!value) dismiss();
    }

    void open() {
        if (!enabled) return;
        requested = true;
        host.removeCallbacks(show);
        host.postDelayed(show,65);
    }

    void dismiss() {
        host.removeCallbacks(show);
        if (!requested && enabled) return;
        requested = false;
        ++generation;
        manager.hideSoftInputFromWindow(host.getWindowToken(), 0);
        manager.restartInput(host);
    }

    boolean active() { return enabled && requested; }

    private void send(String action, String text) {
        if (!active()) return;
        host.post(() -> sink.evaluate("window.arcInput(" + JSONObject.quote(action) + "," + JSONObject.quote(text) + ")"));
    }

    boolean onKeyDown(int code, KeyEvent event) {
        if (!active()) return false;
        switch (code) {
            case KeyEvent.KEYCODE_ENTER: case KeyEvent.KEYCODE_NUMPAD_ENTER: send("exec",""); return true;
            case KeyEvent.KEYCODE_DEL: send("delete",""); return true;
            case KeyEvent.KEYCODE_FORWARD_DEL: send("forward",""); return true;
            case KeyEvent.KEYCODE_DPAD_LEFT: send("left",""); return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT: send("right",""); return true;
            case KeyEvent.KEYCODE_DPAD_UP: send("up",""); return true;
            case KeyEvent.KEYCODE_DPAD_DOWN: send("down",""); return true;
            case KeyEvent.KEYCODE_TAB: send(event.isShiftPressed() ? "prev" : "next",""); return true;
            case KeyEvent.KEYCODE_Z: if (event.isCtrlPressed()) { send("undo",""); return true; } break;
            case KeyEvent.KEYCODE_Y: if (event.isCtrlPressed()) { send("redo",""); return true; } break;
        }
        int ch = event.getUnicodeChar();
        if (ch >= 32 && Character.isValidCodePoint(ch)) {
            send("text", new String(Character.toChars(ch)));
            return true;
        }
        return false;
    }

    InputConnection connection(EditorInfo info) {
        if (!active()) return null;
        // Password variations can select an OEM secure keyboard for math.
        // Ordinary text accepts both variable names and operators.
        info.inputType = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_NORMAL
                       | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS;
        info.imeOptions = EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_EXTRACT_UI
                        | EditorInfo.IME_FLAG_NO_FULLSCREEN | EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING;
        info.initialSelStart = info.initialSelEnd = 0;
        final int token = ++generation;
        return new BaseInputConnection(host, true) {
            private boolean active() { return MathKeyboard.this.active() && token == generation; }

            @Override public boolean commitText(CharSequence text, int cursor) {
                if (active()) send("commit",text.toString());
                return true;
            }
            @Override public boolean setComposingText(CharSequence text, int cursor) {
                if (active()) send("compose",text.toString());
                return true;
            }
            @Override public boolean finishComposingText() {
                if (active()) send("finish","");
                return true;
            }
            @Override public boolean deleteSurroundingText(int before, int after) {
                if (active()) {
                    for (int i=0;i<Math.min(100,before);i++) send("delete","");
                    for (int i=0;i<Math.min(100,after);i++) send("forward","");
                }
                return true;
            }
            @Override public boolean deleteSurroundingTextInCodePoints(int before, int after) {
                return deleteSurroundingText(before,after);
            }
            @Override public boolean performEditorAction(int action) {
                if (active()) send("exec","");
                return true;
            }
            @Override public boolean sendKeyEvent(KeyEvent event) {
                if (active() && event.getAction()==KeyEvent.ACTION_DOWN)
                    return MathKeyboard.this.onKeyDown(event.getKeyCode(),event);
                return true;
            }
        };
    }
}
