package com.spellful.app;

import static org.junit.Assert.assertTrue;
import static org.junit.Assert.assertNotNull;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.CountDownLatch;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class StoreScreensTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();

    @Test public void capturePublicScreens() throws Exception {
        Context app = instrumentation.getTargetContext();
        Intent intent = new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity activity = (MainActivity) instrumentation.startActivitySync(intent);
        try {
            WebView view = activity.getBridge().getWebView();
            capture(view, "/", "Find your magic", "01-welcome");
            capture(view, "/learn", "Spellful Academy", "02-academy");
            capture(view, "/tarot", "Your free tarot reading", "03-tarot");
        } finally {
            instrumentation.runOnMainSync(activity::finish);
        }
    }

    private void capture(WebView view, String route, String heading, String name) throws Exception {
        // The launcher already navigates to the welcome screen. Reloading it here
        // can satisfy the DOM check on the outgoing page while Android paints a spinner.
        if (!route.equals("/")) instrumentation.runOnMainSync(() -> view.loadUrl("https://localhost" + route));
        long deadline = SystemClock.elapsedRealtime() + 60000;
        String ready = "false";
        long stableSince = 0;
        while (SystemClock.elapsedRealtime() < deadline) {
            ArrayBlockingQueue<String> result = new ArrayBlockingQueue<>(1);
            String check = "location.pathname === '" + route + "' && document.readyState === 'complete' && "
                + "Array.from(document.querySelectorAll('h1')).some(h=>h.textContent.includes('" + heading + "'))"
                + " && document.fonts.status === 'loaded' && !document.querySelector('main .animate-spin')";
            instrumentation.runOnMainSync(() -> view.evaluateJavascript(check, result::offer));
            ready = result.poll(3, TimeUnit.SECONDS);
            if ("true".equals(ready)) {
                if (stableSince == 0) stableSince = SystemClock.elapsedRealtime();
                if (SystemClock.elapsedRealtime() - stableSince >= 1500) break;
            } else {
                stableSince = 0;
            }
            SystemClock.sleep(200);
        }
        assertTrue("Expected content on " + route, "true".equals(ready));
        CountDownLatch painted = new CountDownLatch(1);
        instrumentation.runOnMainSync(() -> view.postVisualStateCallback(1, new WebView.VisualStateCallback() {
            @Override public void onComplete(long requestId) {
                view.postOnAnimation(() -> view.postOnAnimation(painted::countDown));
            }
        }));
        assertTrue("Expected a painted frame on " + route, painted.await(10, TimeUnit.SECONDS));
        instrumentation.waitForIdleSync();
        Bitmap screen = instrumentation.getUiAutomation().takeScreenshot();
        assertNotNull(screen);
        File directory = new File(instrumentation.getTargetContext().getFilesDir(), "play-screens");
        assertTrue(directory.isDirectory() || directory.mkdirs());
        try (FileOutputStream out = new FileOutputStream(new File(directory, name + ".png"))) {
            assertTrue(screen.compress(Bitmap.CompressFormat.PNG, 100, out));
        } finally {
            screen.recycle();
        }
    }
}
