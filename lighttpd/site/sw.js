self.addEventListener("push", event => {
    if (!event.data) return;

    let data;
    try {
        data = event.data.json();
    } catch (_) {
        data = {title: "Trash collection alert", body: event.data.text()};
    }

    event.waitUntil(self.registration.showNotification(data.title || "Trash collection alert", {
        body: data.body || "A new bin alert is available.",
        icon: data.icon || "/background.jpg",
        badge: data.badge || "/background.jpg",
        data: {url: data.url || "/"}
    }));
});

self.addEventListener("notificationclick", event => {
    event.notification.close();
    event.waitUntil(clients.openWindow(event.notification.data?.url || "/"));
});
