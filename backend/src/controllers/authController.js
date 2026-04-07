import bcrypt from "bcryptjs"
import cloudinary from "../config/cloudinary.js"
import { generateToken } from "../lib/utils.js";
import SrJrUser from "../models/UserModel.js";
import nodemailer from "nodemailer";
import crypto from "crypto"

export const register = async (req, res) => {

    const { fullName, email, password } = req.body

    try {
        if (!fullName || !email || !password) {
            return res.status(400).json({
                message: "All Fields are Required"
            })
        }
        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 charachters " });
        }

        const existingUser = await SrJrUser.findOne({ email });

        if (existingUser) {
            return res.status(400).json({ message: "Email already exists" });
        }

        // hashing password here
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newUser = new SrJrUser({
            fullName,
            email,
            password: hashedPassword
        })

        if (newUser) {
            generateToken(newUser._id, res);
            await newUser.save();

            res.status(201).json({
                _id: newUser._id,
                fullName: newUser.fullName,
                email: newUser.email,
                profilePic: newUser.profilePic,
            });
        }

        else {
            res.status(400).json({ message: "Invalid existingUser data" })
        }
    } catch (error) {
        console.log("error in register controller function", error.message)
        res.status(500).json({ message: "Internal Server Error" })
    }
};

export const login = async (req, res) => {
    const { email, password } = req.body;
    try {
        const user = await SrJrUser.findOne({ email });
        if (!user) {
            return res.status(400).json({
                message: "Invalid Credentials"
            });
        }

        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) {
            return res.status(400).json({
                message: "Invalid Credentials"
            });
        }

        generateToken(user._id, res);

        // Exclude password before sending user data
        const { password: _, ...userWithoutPassword } = user.toObject();
        res.status(200).json(userWithoutPassword);

    } catch (error) {
        console.log("Error in login controller function:", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
};


export const logout = (req, res) => {
    try {
        res.cookie("jwt", "", { maxAge: 0 });
        res.status(200).json({ message: "Logged Out Successfully" });
    } catch (error) {
        console.log("Error in Logout Controller")
        res.status(500).json({ message: "Internal Server Error " });
    }
};


export const updateProfile = async (req, res) => {
    try {
        const userId = req.SrJrUser._id;
        if (!userId) {
            return res.status(400).json({ message: "User not found" });
        }

        const { fullName, email, profilePicture, biodata, graduationYear, skills, PlatformLinks, branch, dateOfBirth, gender, mobilenumber, domain, college, gpa, currentPassword,
            newPassword, } = req.body;

        const updatedFields = {};

        // Check and update only provided fields
        if (fullName) updatedFields.fullName = fullName;
        if (email) updatedFields.email = email;
        if (biodata) updatedFields.biodata = biodata;
        if (graduationYear) updatedFields.graduationYear = graduationYear;
        if (skills) updatedFields.skills = skills;
        if (PlatformLinks) updatedFields.PlatformLinks = PlatformLinks;
        if (dateOfBirth) updatedFields.dateOfBirth = dateOfBirth;
        if (gender) updatedFields.gender = gender;
        if (mobilenumber) updatedFields.Mobnum = mobilenumber;

        if (branch || college || domain || gpa) {
            const currentUser = await SrJrUser.findById(userId);

            updatedFields.academicDetails = currentUser.academicDetails || {};

            if (branch) updatedFields.academicDetails.Department = branch;
            if (college) updatedFields.academicDetails.college = college;
            if (domain) updatedFields.academicDetails.domain = domain;
            if (gpa) updatedFields.academicDetails.gpa = gpa;
        }

        // Handle profile picture upload separately
        if (profilePicture) {
            const uploadResponse = await cloudinary.uploader.upload(profilePicture);
            updatedFields.profilePicture = uploadResponse.secure_url;
        }

        // 
        const curr_user = await SrJrUser.findById(userId);
        if (currentPassword && newPassword && currentPassword !== newPassword) {
            const isMatch = await bcrypt.compare(currentPassword, curr_user.password);
            if (!isMatch) {
                return res.status(400).json({ message: "Current password is incorrect" });
            }
            const salt = await bcrypt.genSalt(10);
            updatedFields.password = await bcrypt.hash(newPassword, salt);
        }
        // Update user only with provided fields
        const updatedUser = await SrJrUser.findByIdAndUpdate(
            userId,
            { $set: updatedFields },
            { new: true }
        );

        res.status(200).json(updatedUser);
    } catch (error) {
        console.log("Error in Update Profile Controller:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
};


export const checkAuth = (req, res) => {
    try {
        if (!req.SrJrUser) {
            return res.status(401).json({ message: "Unauthorized: No user data found" });
        }
        res.status(200).json(req.SrJrUser);
    } catch (error) {
        console.error("Error in checkAuth controller:", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

export const deleteSrJruser = async (req, res) => {
    try {

        const userId = req.SrJrUser.id;
        const deletedUser = await SrJrUser.findByIdAndDelete(userId)

        if (!deletedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        res.status(200).json({ message: "User deleted successfully" });

    } catch (error) {
        console.error("Error in deleting user:", error.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

export const forgotpassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ message: "An email is required" });
        }

        await sendPasswordResetOtpEmail(email, res);
    } catch (error) {
        console.log("Error while reseting password ", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
}
export const resetpassword = async (req, res) => {
    const { password, token } = req.body;

    try {
        if (!token) return res.status(400).json({ message: "Token is required" });

        const user = await SrJrUser.findOne({
            resetPasswordToken: token,
            resetTokenExpires: { $gt: Date.now() }, // token is not expired
        });

        if (!user) {
            return res.status(400).json({ message: "Invalid or expired token" });
        }

        // Validate password
        if (!password || password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        user.password = hashedPassword;

        // Clear the reset token and expiry
        user.resetPasswordToken = null;
        user.resetTokenExpires = 0;

        await user.save();

        res.status(200).json({ message: "Password updated successfully" });
    } catch (err) {
        console.error("Error resetting password:", err.message);
        res.status(500).json({ message: "Internal Server Error" });
    }
};

const sendPasswordResetOtpEmail = async (email, res) => {
    try {
        const existingUser = await SrJrUser.findOne({ email });
        if (!existingUser) {
            return res.status(404).json({ message: "There's no account for the provided email" });
        }

        const token = crypto.randomBytes(32).toString("hex");
        const expires = Date.now() + 1000 * 60 * 30;

        existingUser.resetPasswordToken = token;
        existingUser.resetTokenExpires = expires;
        await existingUser.save();

        const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
                user: "shubham4206pict@gmail.com",
                pass: process.env.EmailPassword,
            },
        });

        const resetUrl = `${process.env.CLIENTLINK}/resetpassword/${token}`;

        const mailOptions = {
            from: "shubham4206pict@gmail.com",
            to: existingUser.email,
            subject: "🔒 SrJr | Reset Your Password",
            html: `
    <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; background: #f8f9fa; border-radius: 10px; border: 1px solid #ddd;">
      <h2 style="color: #343a40;">🔐 SrJr Password Reset</h2>
      <p>Hello <strong>${existingUser.fullName || 'User'}</strong>,</p>
      <p>We received a request to reset your SrJr account password.</p>
      <p>
        Click the button below to reset your password. This link is valid for only <strong>30 minutes</strong>.
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}" style="padding: 12px 20px; background-color: #0d6efd; color: #fff; text-decoration: none; border-radius: 5px; font-weight: bold;">
          Reset Password
        </a>
      </div>
      <p>If you did not request this, please ignore this email.</p>
      <hr style="margin: 30px 0;" />
      <p style="font-size: 13px; color: #6c757d;">
        This email was sent by <strong>SrJr Platform</strong> | For support, contact us at shubham4206pict@gmail.com
      </p>
    </div>
  `
        };


        transporter.sendMail(mailOptions, (err, info) => {
            if (err) {
                console.error("Email send failed:", err);
                return res.status(500).json({ message: "Email send failed" });
            }
            res.status(200).json({ message: "Reset link sent!" });
        });

    } catch (error) {
        console.error("Error in sendPasswordResetOtpEmail:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
}