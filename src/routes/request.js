const express = require("express");
const requestRouter = express.Router();

const { userAuth } = require("../middlewares/auth");
const ConnectionRequest = require("../models/connectionRequest");
const User = require("../models/user");

requestRouter.post("/request/send/:status/:toUserId", userAuth, async (req, res) => {
    try {
        const { toUserId } = req.params;
        const fromUserId = req.user._id;
        const status =
            req.params.status.charAt(0).toUpperCase() +
            req.params.status.slice(1).toLowerCase();

        const allowedStatus = ["Interested", "Ignored"];
        if (!allowedStatus.includes(status)) {
            return res.status(400).json({ message: "Invalid status type: " + status });
        }

        if (fromUserId.equals(toUserId)) {
            return res.status(400).json({ message: "Cannot send a connection request to yourself." });
        }

        const toUser = await User.findById(toUserId).select("firstName");
        if (!toUser) {
            return res.status(404).json({ message: "User not found!" })
        }

        const existingConnection = await ConnectionRequest.exists({
            $or: [
                { fromUserId, toUserId },
                { fromUserId: toUserId, toUserId: fromUserId }
            ]
        });
        if (existingConnection) {
            return res.status(400).send({ message: "Connection Request Already Exist!" })
        }

        const connectionRequest = new ConnectionRequest({
            fromUserId,
            toUserId,
            pairKey: [fromUserId.toString(), toUser._id.toString()].sort().join(":"),
            status
        });

        const data = await connectionRequest.save();

        res.json({
            message: status === "Interested"
                ? `Connection request sent to ${toUser.firstName}.`
                : `Ignored ${toUser.firstName}.`,
            data
        })

    } catch (err) {
        if (err.code === 11000 && err.keyPattern?.pairKey) {
            return res.status(400).json({ message: "Connection Request Already Exist!" });
        }
        res.status(400).send("Error:" + err.message)
    }
})

requestRouter.post("/request/review/:status/:requstId", userAuth, async (req, res) => {
    try {
        const loggedInUser = req.user;
        const { status, requstId } = req.params;

        const allowedStatus = ["Accepted", "Rejected"];
        if (!allowedStatus.includes(status)) {
            return res.status(400).json({ messaage: "Status not allowed!" });
        }

        const connectionRequest = await ConnectionRequest.findOne({
            _id: requstId,
            status: "Interested",
            toUserId: loggedInUser._id
        })

        if (!connectionRequest) {
            return res
                .status(404)
                .json({ message: "Connection request not found" });
        }

        connectionRequest.status = status;

        const data = await connectionRequest.save();

        res.json({ message: "Connection request " + status, data });
    } catch (err) {
        res.status(400).send("ERROR: " + err.message);
    }

})

module.exports = requestRouter;
