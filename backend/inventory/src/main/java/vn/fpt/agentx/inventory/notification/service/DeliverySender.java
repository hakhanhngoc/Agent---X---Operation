package vn.fpt.agentx.inventory.notification.service;

import vn.fpt.agentx.inventory.notification.entity.NotificationDelivery;
import vn.fpt.agentx.inventory.notification.entity.NotificationEvent;

public interface DeliverySender {

    NotificationDelivery.Channel channel();

    /**
     * Gửi event qua channel. Throw exception nếu lỗi — caller sẽ retry.
     */
    void send(NotificationEvent event, NotificationDelivery delivery) throws Exception;
}
