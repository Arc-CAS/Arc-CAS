package online.cyandust.cas;

import android.content.*;
import android.os.*;
import org.json.JSONObject;

/** One job at a time. All state changes run on the main looper. */
final class Engine {
    interface Callback { void answer(int id, String result); }
    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Callback callback;
    private final Messenger receiver;
    private ServiceConnection link;
    private Messenger remote;
    private String request;
    private int pending;
    private final Runnable timeout = () -> interrupt("计算超时，已停止。请简化表达式");

    Engine(Context context, Callback callback) {
        this.context = context;
        this.callback = callback;
        receiver = new Messenger(new Handler(Looper.getMainLooper(), reply -> {
            if (pending == reply.arg1) finish(reply.getData().getString("response"));
            return true;
        }));
    }

    private String error(String message) {
        return "{\"ok\":false,\"error\":" + JSONObject.quote(message) + "}";
    }

    void run(int id, String payload) {
        if (pending != 0 || id <= 0 || payload == null || payload.length() > 65536) {
            callback.answer(id, error("引擎忙或输入过长"));
            return;
        }
        pending = id;
        request = payload;
        main.postDelayed(timeout, remote == null ? 45000 : 18000);
        if (remote != null) { send(); return; }
        link = new ServiceConnection() {
            @Override public void onServiceConnected(ComponentName name, IBinder binder) {
                if (this != link) return;
                remote = new Messenger(binder);
                send();
            }
            @Override public void onServiceDisconnected(ComponentName name) {
                if (this != link) return;
                release();
                finish(error("计算进程已停止，可重新尝试"));
            }
        };
        if (!context.bindService(new Intent(context, MathService.class), link, Context.BIND_AUTO_CREATE)) {
            link = null;
            finish(error("无法启动本地计算服务"));
        }
    }

    private void send() {
        if (pending == 0) return;
        Message msg = Message.obtain(null, MathService.RUN, pending, 0);
        msg.getData().putString("request", request);
        msg.replyTo = receiver;
        try { remote.send(msg); }
        catch (RemoteException failure) {
            release();
            finish(error("计算进程已断开，请重试"));
        }
    }

    private void finish(String json) {
        if (pending == 0) return;
        int id = pending;
        main.removeCallbacks(timeout);
        pending = 0;
        request = null;
        callback.answer(id, json);
    }

    private void release() {
        if (link != null) context.unbindService(link);
        link = null;
        remote = null;
    }

    void cancel(int id) {
        if (pending == id) interrupt("计算已取消");
    }

    private void interrupt(String message) {
        if (pending == 0) return;
        if (remote != null) {
            try { remote.send(Message.obtain(null, MathService.STOP)); }
            catch (RemoteException ignored) {}
        }
        release();
        finish(error(message));
    }

    void close() {
        interrupt("已关闭");
        release();
    }
}
