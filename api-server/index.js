/*
 * Module dependencies
 */
const express = require('express')
const cors = require('cors')
const query = require('./query');
const createIdentity = require('./createCar')
const updateStatus = require('./changeOwner')
const bodyParser = require('body-parser')


const app = express()

// To control CORSS-ORIGIN-RESOURCE-SHARING( CORS )
app.use(cors())
app.options('*', cors());

// To parse encoded data
app.use( bodyParser.json() );       // to support JSON-encoded bodies
app.use(bodyParser.urlencoded({     // to support URL-encoded bodies
  extended: true
}));


// READ ALL, or SEARCH by unique ID / department / clearance status.
// query.js decides which chaincode function to evaluate from the shape of req.query.
app.get('/get-identity', function (req, res) {
    query.main( req.query )
    .then(result => {
        // Every chaincode query returns [{ Key, Record }], so one response shape works for
        // read-all, single-ID lookup and filtered search alike.
        res.send( JSON.parse( result.toString() ) )
    })
    .catch(err => {
        console.error({ err })
        res.status(500).send({ message: err.message })
    })
})

// CREATE a new employee identity
app.post('/create', function (req, res) {
    createIdentity.main( req.body  )
    .then(result => {
        res.send({message: 'Created successfully'})
    })
    .catch(err => {
        console.error({ err })
        res.status(500).send({ message: err.message })
    })
})

// UPDATE the clearance status of an existing identity
app.post('/update', function (req, res) {
    updateStatus.main( req.body  )
    .then(result => {
        res.send({message: 'Updated successfully'})
    })
    .catch(err => {
        console.error({ err })
        res.status(500).send({ message: err.message })
    })
})

app.listen(3000, () => console.log('Server is running at port 3000'))
