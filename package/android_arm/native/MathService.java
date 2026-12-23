package online.cyandust.cas;

import android.app.Service;
import android.content.Intent;
import android.os.*;
import com.chaquo.python.Python;
import com.chaquo.python.PyObject;
import com.chaquo.python.android.AndroidPlatform;

/** Bound only by the calculator activity. A separate process makes cancellation
 * effective even while an uninterruptible SymPy routine is running. */
public final class MathService extends Service {
    static final int RUN = 1, STOP = 2;
    private HandlerThread thread;
    private Handler jobs;
    private Messenger service;
    private PyObject api;

    @Override public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("SymPy", android.os.Process.THREAD_PRIORITY_BACKGROUND);
        thread.start();
        jobs = new Handler(thread.getLooper());
        service = new Messenger(new Handler(Looper.getMainLooper(), msg -> {
            if (msg.what == STOP) {
                android.os.Process.killProcess(android.os.Process.myPid());
            } else if (msg.what == RUN) {
                final String input = msg.getData().getString("request");
                final Messenger reply = msg.replyTo;
                final int id = msg.arg1;
                jobs.post(() -> compute(id, input, reply));
            }
            return true;
        }));
    }

    private void compute(int id, String request, Messenger reply) {
        String result;
        try {
            if (!Python.isStarted()) Python.start(new AndroidPlatform(this));
            if (api == null) api = Python.getInstance().getModule("android_cas");
            result = api.callAttr("run", request, getNoBackupFilesDir().getAbsolutePath()).toString();
        } catch (Throwable error) {
            android.util.Log.e("ArcCAS", "Engine initialization or dispatch failed", error);
            result = "{\"ok\":false,\"error\":\"本地数学引擎无法完成计算，请重新打开应用\"}";
        }
        if (result.length() > 330000)
            result = "{\"ok\":false,\"error\":\"结果过长，请分步计算\"}";
        Message answer = Message.obtain(null, RUN, id, 0);
        answer.getData().putString("response", result);
        try {
            reply.send(answer);
        } catch (RemoteException ignored) {
            // The activity has already closed.
        }
    }

    @Override public IBinder onBind(Intent intent) { return service.getBinder(); }

    @Override public void onDestroy() {
        thread.quitSafely();
        super.onDestroy();
    }
}
